/** The verification queue as admins read it and decide on it. Decisions run under the lock of `Rankings`. */
import { BoundQuery, RecordId, surql, type Surreal } from 'surrealdb';
import { assertImpartial } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import { logDecision, type Decision } from '#lib/server/moderation/moderation.ts';
import { coverLevelOf } from '#lib/server/following/coverLevels.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { Measures } from '#lib/shared/rankings/playLimits.ts';
import type { VerificationKind, VerificationState } from '#lib/shared/rankings/rankingRules.ts';
import type {
	SimilarPlay,
	VerificationEntry,
	VerificationPage
} from '#lib/shared/rankings/verification.ts';
import { playerRecord, playRecord, type ChartRow, type PlayRow } from './rankingRecords';
import type { Standings } from './standings';
import type { EntryRow, VerificationQueue } from './verificationQueue';

export interface VerificationFilter {
	kind?: VerificationKind;
	state: VerificationState;
	/** Counted from 0. */
	page: number;
}

interface FullChart extends ChartRow {
	title: string;
	levelId: string;
	authorName: string;
	songName: string;
	coverHash?: string;
	notesPerSecond?: number;
}

/** Who hears from a moderator about an entry, and about which level. */
export interface Addressee {
	userId: string;
	levelId: string;
	label: string;
}

interface FullPlay extends PlayRow {
	playerName: string;
	isPlayerExcluded: boolean;
	fullChart: FullChart;
}

const otherPlaysShown = 5;
const otherPlaysCompared = 40;
const entryId = /^(chart|play)_[a-z0-9]{8,40}$/;

const actionNames: Record<VerificationState, Record<VerificationKind, string>> = {
	confirmed: { chart: 'confirm chart for ranking', play: 'confirm play' },
	rejected: { chart: 'exclude chart from ranking', play: 'remove play' },
	postponed: { chart: 'postpone chart', play: 'postpone play' },
	waiting: { chart: 'undo decision on chart', play: 'undo decision on play' }
};

const chartFields = `*, level.title AS title, record::id(level) AS levelId, author.name AS authorName,
	level.songName AS songName, level.coverHash AS coverHash`;

function chartLabel({ title, difficulty }: FullChart): string {
	return `${title} (${difficulty})`;
}

function playLabel({ playerName, fullChart }: FullPlay): string {
	return `${playerName} on ${chartLabel(fullChart)}`;
}

export class Verification {
	constructor(
		private readonly surreal: Surreal,
		private readonly queue: VerificationQueue,
		private readonly standings: Standings
	) {}

	/** What waits for a person, for the badge of the admin pages. */
	countWaiting(): Promise<number> {
		return this.count('waiting');
	}

	/** One entry a page. Open ones oldest first, decided ones newest first. Past the end it is the last one. */
	async list({ kind, state, page }: VerificationFilter): Promise<VerificationPage> {
		const total = await this.count(state, kind);
		const shownPage = Math.max(0, Math.min(page, total - 1));
		const query = surql`SELECT * FROM verificationEntry WHERE state = ${state}`;
		if (kind !== undefined) query.append(surql` AND kind = ${kind}`);
		let order = 'createdAt ASC';
		if (state === 'confirmed' || state === 'rejected') order = 'decidedAt DESC';
		query.append(new BoundQuery(` ORDER BY ${order}`));
		query.append(surql` LIMIT 1 START ${shownPage}`);
		const row = await queryFirst<EntryRow>(this.surreal, query);
		return { entry: row && (await this.withSubject(row)), page: shownPage, total };
	}

	private async count(state: VerificationState, kind?: VerificationKind): Promise<number> {
		const query = surql`SELECT count() AS total FROM verificationEntry WHERE state = ${state}`;
		if (kind !== undefined) query.append(surql` AND kind = ${kind}`);
		query.append(new BoundQuery(' GROUP ALL'));
		const counted = await queryFirst<{ total: number }>(this.surreal, query);
		return counted?.total || 0;
	}

	/**
	 * `decision.targetId` is the entry. `seenState` is what the decision was made on: if somebody else was faster,
	 * it is refused.
	 */
	async decide(
		decision: Decision,
		seenState: VerificationState,
		state: Exclude<VerificationState, 'waiting'>
	): Promise<void> {
		const entry = await this.findEntry(decision.targetId);
		if (entry.state !== seenState) {
			throw new RequestError(409, 'Somebody has decided this in the meantime.');
		}
		if (entry.state === 'confirmed' || entry.state === 'rejected') {
			throw new RequestError(409, 'Undo the decision first.');
		}
		await this.change(decision, entry, state);
	}

	/** The player of a play, the mapper of a chart. */
	async addresseeOf(decision: Decision): Promise<Addressee> {
		const entry = await this.findEntry(decision.targetId);
		const userId = await this.ownerOf(entry);
		assertImpartial(decision.admin, userId);
		const subject = await queryFirst<{ level: RecordId }>(
			this.surreal,
			surql`SELECT level FROM ${entry.subject}`
		);
		if (userId === undefined || !subject)
			throw new RequestError(404, 'There is nobody to write to.');
		return { userId, levelId: idOf(subject.level), label: await this.labelOf(entry) };
	}

	/** Puts a decided entry back to waiting. */
	async undo(decision: Decision): Promise<void> {
		const entry = await this.findEntry(decision.targetId);
		if (entry.state === 'waiting') {
			throw new RequestError(409, 'There is no decision to undo.');
		}
		await this.change(decision, entry, 'waiting');
	}

	/** Removes a play that nobody had asked about; `decision.targetId` is the play. */
	async removePlay(decision: Decision): Promise<void> {
		const play = playRecord(decision.targetId);
		const known = await queryFirst(this.surreal, surql`SELECT id FROM ${play}`);
		if (!known) throw new RequestError(404, 'There is no such play.');
		if ((await this.queue.find(play)) === undefined) await this.queue.create('play', play, []);
		const entry = await this.queue.find(play);
		if (entry === undefined || entry.state === 'rejected') {
			throw new RequestError(409, 'This play is removed already.');
		}
		await this.change(decision, entry, 'rejected');
	}

	private async change(
		decision: Decision,
		entry: EntryRow,
		state: VerificationState
	): Promise<void> {
		if (decision.note === '') throw new RequestError(400, 'Give a reason.');
		assertImpartial(decision.admin, await this.ownerOf(entry));
		const label = await this.labelOf(entry);
		if (state === 'waiting') {
			await this.surreal.query(
				surql`UPDATE ${entry.id} SET state = 'waiting', decidedBy = NONE, decidedAt = NONE,
					decidedStars = NONE, note = NONE`
			);
		} else {
			await this.surreal.query(
				surql`UPDATE ${entry.id} SET state = ${state}, decidedBy = ${decision.admin.name},
					decidedAt = time::now(), note = ${decision.note.slice(0, 1000)},
					decidedStars = ${entry.subject}.stars`
			);
		}
		await this.surreal.query(surql`UPDATE ${entry.subject} SET verification = ${state}`);
		await this.surreal.query(logDecision(decision, actionNames[state][entry.kind], label));
		await this.refresh(entry);
	}

	private async refresh({ kind, subject }: EntryRow): Promise<void> {
		if (kind === 'chart') {
			await this.standings.refreshChart(subject);
			return;
		}
		const play = await queryFirst<PlayRow>(this.surreal, surql`SELECT * FROM ${subject}`);
		if (play) await this.standings.refreshPlays(play.chart, play.user);
	}

	private async findEntry(id: string): Promise<EntryRow> {
		let entry: EntryRow | undefined;
		if (entryId.test(id)) {
			entry = await queryFirst<EntryRow>(
				this.surreal,
				surql`SELECT * FROM ${new RecordId('verificationEntry', id)}`
			);
		}
		if (!entry) throw new RequestError(404, 'There is no such entry.');
		return entry;
	}

	/** The author of a chart, the player of a play. */
	private async ownerOf({ subject }: EntryRow): Promise<string | undefined> {
		const owner = await queryFirst<RecordId>(
			this.surreal,
			surql`SELECT VALUE author ?? user FROM ${subject}`
		);
		return owner && idOf(owner);
	}

	private async labelOf(entry: EntryRow): Promise<string> {
		if (entry.kind === 'chart') {
			const chart = await this.findChart(entry.subject);
			return (chart && chartLabel(chart)) || '';
		}
		const play = await this.findPlay(entry.subject);
		return (play && playLabel(play)) || '';
	}

	private async findChart(chart: RecordId): Promise<FullChart | undefined> {
		return queryFirst<FullChart>(
			this.surreal,
			new BoundQuery(`SELECT ${chartFields}, array::first(level.difficulties[WHERE
				characteristic = $parent.characteristic AND name = $parent.difficulty
				].notesPerSecond) AS notesPerSecond FROM `).append(surql`${chart}`)
		);
	}

	private async findPlay(play: RecordId): Promise<FullPlay | undefined> {
		const row = await queryFirst<Omit<FullPlay, 'fullChart'>>(
			this.surreal,
			surql`SELECT *, user.name AS playerName,
				(SELECT VALUE id FROM rankingExclusion WHERE user = $parent.user) != [] AS isPlayerExcluded
				FROM ${play}`
		);
		const fullChart = row && (await this.findChart(row.chart));
		if (!row || !fullChart) return undefined;
		return { ...row, fullChart };
	}

	private async withSubject(row: EntryRow): Promise<VerificationEntry | undefined> {
		const entry = {
			id: idOf(row.id),
			reasons: row.reasons,
			state: row.state,
			createdAt: row.createdAt.toDate().toISOString(),
			decidedBy: row.decidedBy,
			decidedAt: row.decidedAt?.toDate().toISOString(),
			note: row.note
		};
		if (row.kind === 'chart') {
			const chart = await this.findChart(row.subject);
			return chart && { ...entry, kind: 'chart', chart: await this.chartDetails(chart) };
		}
		const play = await this.findPlay(row.subject);
		return play && { ...entry, kind: 'play', play: await this.playDetails(play) };
	}

	private async chartDetails(chart: FullChart) {
		const best = await queryRows<{ playerName: string; accuracy: number }>(
			this.surreal,
			surql`SELECT user.name AS playerName, accuracy, score FROM play
				WHERE chart = ${chart.id} AND isBest = true ORDER BY score DESC LIMIT 3`
		);
		return {
			...this.chartName(chart),
			authorName: chart.authorName,
			versionNumber: chart.versionNumber,
			stars: chart.stars,
			noteCount: chart.noteCount,
			playedSeconds: chart.playedSeconds,
			playerCount: chart.playerCount,
			best: best.map(({ playerName, accuracy }) => ({ playerName, accuracy }))
		};
	}

	private async playerNumbers({ id, user }: FullPlay) {
		const newest = await queryRows<{ measures: Measures }>(
			this.surreal,
			surql`SELECT measures, receivedAt FROM play WHERE user = ${user} AND id != ${id}
				ORDER BY receivedAt DESC LIMIT ${otherPlaysCompared}`
		);
		const plays = await queryFirst<{ total: number }>(
			this.surreal,
			surql`SELECT count() AS total FROM play WHERE user = ${user} GROUP ALL`
		);
		const player = await queryFirst<{ averageAccuracy: number; countingPlays: number }>(
			this.surreal,
			surql`SELECT averageAccuracy, countingPlays FROM ${playerRecord(idOf(user))}`
		);
		const numbers = {
			playCount: plays?.total || 0,
			otherMeasures: newest.map(({ measures }) => measures)
		};
		if (!player || player.countingPlays === 0) return numbers;
		return { ...numbers, averageAccuracy: player.averageAccuracy };
	}

	private chartName(chart: FullChart) {
		const { levelId, title, coverHash } = chart;
		return {
			chartId: idOf(chart.id),
			levelId,
			title,
			coverAddress: coverLevelOf({ id: levelId, title, coverHash }).coverAddress,
			difficulty: chart.difficulty,
			characteristic: chart.characteristic
		};
	}

	/** Only for a play that is nearly a copy: whose movement is just similar is nobody's business. */
	private async similarPlay({ flags, nearestPlay }: FullPlay): Promise<SimilarPlay | undefined> {
		if (nearestPlay === undefined || !flags.includes('resemblesOther')) return undefined;
		const { play, seconds, isMirrored, shift } = nearestPlay;
		const other = await queryFirst<{ playerName: string; recording?: string }>(
			this.surreal,
			surql`SELECT user.name AS playerName, recording FROM ${play}`
		);
		if (!other) return undefined;
		return {
			playId: idOf(play),
			playerName: other.playerName,
			hasRecording: other.recording !== undefined,
			alignment: { seconds, isMirrored, shift }
		};
	}

	private async playDetails(play: FullPlay) {
		const others = await queryRows<FullPlay & { title: string; difficulty: string }>(
			this.surreal,
			surql`SELECT *, level.title AS title, chart.difficulty AS difficulty FROM play
				WHERE user = ${play.user} AND id != ${play.id}
				ORDER BY groove DESC, receivedAt DESC LIMIT ${otherPlaysShown}`
		);
		const reports = await queryRows<string>(
			this.surreal,
			surql`SELECT VALUE text FROM playReport WHERE play = ${play.id}`
		);
		const player = await this.playerNumbers(play);
		return {
			...this.chartName(play.fullChart),
			...player,
			id: idOf(play.id),
			playerId: idOf(play.user),
			playerName: play.playerName,
			isPlayerExcluded: play.isPlayerExcluded,
			stars: play.fullChart.stars,
			score: play.score,
			accuracy: play.accuracy,
			missCount: play.missCount,
			groove: play.groove,
			flags: play.flags,
			measures: play.measures,
			similar: await this.similarPlay(play),
			hasRecording: play.recording !== undefined,
			receivedAt: play.receivedAt.toDate().toISOString(),
			reports,
			others: others.map((other) => ({
				title: other.title,
				difficulty: other.difficulty,
				accuracy: other.accuracy,
				groove: other.groove,
				flags: other.flags,
				receivedAt: other.receivedAt.toDate().toISOString()
			}))
		};
	}
}
