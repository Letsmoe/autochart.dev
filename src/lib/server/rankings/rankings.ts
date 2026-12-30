/**
 * The rankings as the rest of the server uses them. Whatever changes standings runs one after another, so that
 * totals never miss a play that arrives at the same moment.
 */
import { surql, type Surreal } from 'surrealdb';
import { assertAbove } from '#lib/server/auth/guards.ts';
import { queryFirst } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { logDecision, type Decision } from '#lib/server/moderation/moderation.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { BlobStorage } from '#lib/server/storage/blobStorage.ts';
import { createLock } from '#lib/server/storage/lock.ts';
import type { RaceChoices } from '#lib/shared/rankings/boards.ts';
import type { MissedDifficulty } from '#lib/shared/rankings/missedNotes.ts';
import type { ProgressRange, ProgressReport } from '#lib/shared/rankings/progress.ts';
import type { VerificationState } from '#lib/shared/rankings/rankingRules.ts';
import { Boards } from './boards';
import { Charts } from './charts';
import { isRaceable, raceChoices, type RaceRequest } from './ghosts';
import { MissedNotes } from './missedNotes';
import { takePlaces } from './placeHistory';
import { Players, type ExcludedPlayer, type Participation } from './players';
import { PlayProgress } from './playProgress';
import { Plays, type AcceptedPlay } from './plays';
import { chartRecord, playRecord, type ChartRow, type PlayRow } from './rankingRecords';
import { Recordings } from './recordings';
import { Standings } from './standings';
import { Verification, type Addressee } from './verification';
import { VerificationQueue } from './verificationQueue';

export const reportLength = 500;

export class Rankings {
	readonly boards: Boards;
	private readonly withLock = createLock();
	private readonly charts: Charts;
	private readonly standings: Standings;
	private readonly queue: VerificationQueue;
	private readonly verification: Verification;
	private readonly recordings: Recordings;
	private readonly players: Players;
	private readonly plays: Plays;
	private readonly progress: PlayProgress;
	private readonly missed: MissedNotes;

	constructor(
		private readonly surreal: Surreal,
		private readonly storage: BlobStorage,
		private readonly now: () => Date
	) {
		this.boards = new Boards(surreal);
		this.queue = new VerificationQueue(surreal);
		this.charts = new Charts(surreal, storage);
		this.standings = new Standings(surreal, this.queue);
		this.recordings = new Recordings(surreal, storage);
		this.players = new Players(surreal, this.recordings, this.standings);
		this.verification = new Verification(surreal, this.queue, this.standings);
		this.plays = new Plays(surreal, storage, this.charts, this.standings, this.queue, now);
		this.progress = new PlayProgress(surreal, now);
		this.missed = new MissedNotes(surreal, this.charts);
	}

	/** Rates new and changed levels, and follows levels that were hidden, published or taken down. */
	async runJob(): Promise<void> {
		for (const levelId of await this.charts.unratedLevels()) {
			await this.withLock(() => this.rateLevel(levelId));
		}
		for (const chart of await this.standings.outdatedCharts()) {
			await this.withLock(() => this.standings.refreshChart(chart));
		}
	}

	removeOldRecordings(): Promise<void> {
		return this.withLock(() => this.recordings.removeOld(this.now()));
	}

	takePlaces(): Promise<void> {
		return this.withLock(() => takePlaces(this.surreal, this.now()));
	}

	participation(userId: string): Promise<Participation> {
		return this.players.participation(userId);
	}

	agree(userId: string, version: number): Promise<void> {
		return this.withLock(() => this.players.agree(userId, version));
	}

	setTraining(userId: string, isAllowed: boolean): Promise<void> {
		return this.withLock(() => this.players.setTraining(userId, isAllowed));
	}

	setDifficultyAdvice(userId: string, isAllowed: boolean): Promise<void> {
		return this.withLock(() => this.players.setDifficultyAdvice(userId, isAllowed));
	}

	setProgress(userId: string, isAllowed: boolean): Promise<void> {
		return this.withLock(() => this.players.setProgress(userId, isAllowed));
	}

	/** For the player themselves only. Reads only, so plays do not wait for it. */
	progressOf(userId: string, range: ProgressRange): Promise<ProgressReport | undefined> {
		return this.progress.of(userId, range);
	}

	setHints(userId: string, isAllowed: boolean): Promise<void> {
		return this.withLock(() => this.players.setHints(userId, isAllowed));
	}

	/** Where the level's maker sees players miss. Reads only, so plays do not wait for it. */
	missedNotes(userId: string, levelId: string): Promise<MissedDifficulty[]> {
		return this.missed.of(userId, levelId);
	}

	withdraw(userId: string): Promise<void> {
		return this.withLock(() => this.players.withdraw(userId));
	}

	setCountry(userId: string, country: string): Promise<void> {
		return this.withLock(() => this.players.setCountry(userId, country));
	}

	/** For the deletion of an account; its levels are deleted before. */
	removeAllOf(userId: string): Promise<void> {
		return this.withLock(() => this.players.removeAllOf(userId));
	}

	openTickets(userId: string, headsetId: string): Promise<string[]> {
		return this.withLock(() => this.plays.openTickets(userId, headsetId));
	}

	submit(userId: string, file: Uint8Array): Promise<AcceptedPlay> {
		return this.withLock(() => this.plays.submit(userId, file));
	}

	/** Everything the rankings know about a level that is deleted. */
	removeLevel(levelId: string): Promise<void> {
		return this.withLock(() => this.players.removeLevel(levelId));
	}

	countWaiting(): Promise<number> {
		return this.verification.countWaiting();
	}

	listVerification: Verification['list'] = (filter) => this.verification.list(filter);

	decide(
		decision: Decision,
		seenState: VerificationState,
		state: Exclude<VerificationState, 'waiting'>
	): Promise<void> {
		return this.withLock(() => this.verification.decide(decision, seenState, state));
	}

	undo(decision: Decision): Promise<void> {
		return this.withLock(() => this.verification.undo(decision));
	}

	/** `decision.targetId` is the entry. */
	addresseeOf(decision: Decision): Promise<Addressee> {
		return this.verification.addresseeOf(decision);
	}

	/** `decision.targetId` is the play. */
	removePlay(decision: Decision): Promise<void> {
		return this.withLock(() => this.verification.removePlay(decision));
	}

	/** `decision.targetId` is the account. Also used to take an exclusion back. */
	changeExclusion(decision: Decision, excluded: boolean): Promise<void> {
		return this.withLock(async () => {
			const user = userRecord(decision.targetId);
			const account = await queryFirst<{ name: string; role: string }>(
				this.surreal,
				surql`SELECT name, role FROM ${user}`
			);
			if (!account) throw new RequestError(404, 'There is no such account.');
			assertAbove(decision.admin, { id: decision.targetId, role: account.role });
			if (decision.note === '') throw new RequestError(400, 'Give a reason.');
			let action = 'exclude player from ranking';
			if (excluded) {
				await this.players.exclude(decision.targetId);
			} else {
				action = 'readmit player to ranking';
				await this.players.readmit(decision.targetId);
			}
			await this.surreal.query(logDecision(decision, action, account.name));
		});
	}

	listExcluded(): Promise<ExcludedPlayer[]> {
		return this.players.listExcluded();
	}

	/** Puts a play in front of a person; it goes on counting until then. */
	reportPlay(reporterId: string, playId: string, text: string): Promise<void> {
		return this.withLock(async () => {
			const play = await this.shownPlay(playId);
			if (idOf(play.user) === reporterId) {
				throw new RequestError(400, 'This is your own play.');
			}
			const reporter = userRecord(reporterId);
			const known = await queryFirst(
				this.surreal,
				surql`SELECT id FROM playReport WHERE play = ${play.id} AND reporter = ${reporter}`
			);
			if (known) throw new RequestError(409, 'You have reported this play already.');
			const report = { play: play.id, reporter, text: text.slice(0, reportLength) };
			await this.surreal.query(surql`CREATE playReport CONTENT ${report}`);
			await this.queue.addReported(play);
		});
	}

	/** The file of a play, for admins. */
	async recordingOf(playId: string): Promise<Uint8Array | undefined> {
		const play = await queryFirst<PlayRow>(
			this.surreal,
			surql`SELECT recording FROM ${playRecord(playId)}`
		);
		if (play?.recording === undefined) return undefined;
		return this.storage.get(play.recording);
	}

	/** The zip of the version a chart belongs to, for admins, also once the level has changed or is hidden. */
	async archiveOf(chartId: string): Promise<Uint8Array | undefined> {
		const chart = await queryFirst<ChartRow>(
			this.surreal,
			surql`SELECT archiveHash FROM ${chartRecord(chartId)}`
		);
		if (!chart) return undefined;
		return this.storage.get(chart.archiveHash);
	}

	/** The file of a play that everybody may watch. */
	async replayOf(playId: string): Promise<Uint8Array | undefined> {
		const play = await this.boards.watchableRecording(playId);
		if (!play) return undefined;
		return this.storage.get(play.recording);
	}

	raceChoices(request: RaceRequest): Promise<RaceChoices | undefined> {
		return raceChoices(this.surreal, this.boards, request);
	}

	/** Like `replayOf`, but nothing of players whom the viewer blocks. */
	async raceReplayOf(playId: string, viewerId?: string): Promise<Uint8Array | undefined> {
		const play = await this.boards.watchableRecording(playId);
		if (!play || !(await isRaceable(this.surreal, play.playerId, viewerId))) return undefined;
		return this.storage.get(play.recording);
	}

	private async rateLevel(levelId: string): Promise<void> {
		try {
			for (const chart of await this.charts.rate(levelId)) {
				await this.standings.refreshChart(chartRecord(chart));
			}
		} catch (error) {
			console.error(`The level ${levelId} could not be rated`, error);
		}
	}

	private async shownPlay(playId: string): Promise<PlayRow> {
		const play = await queryFirst<PlayRow>(
			this.surreal,
			surql`SELECT * FROM ${playRecord(playId)} WHERE isBest = true`
		);
		if (!play) throw new RequestError(404, 'There is no such play.');
		return play;
	}
}
