/**
 * Links with which a player dares others to beat one of their plays. A link lasts as long as its record, and works
 * only while the play may be raced. Between players of whom one blocks the other there is no link.
 */
import { randomBytes } from 'node:crypto';
import { BoundQuery, RecordId, surql, type Surreal } from 'surrealdb';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { BlobStorage } from '#lib/server/storage/blobStorage.ts';
import type { DareBeater, OwnScoreLink, ScoreDare } from '#lib/shared/rankings/scoreLinks.ts';
import { isWatchable } from './boards';
import { isOnSite, playRecord, type PlayRow } from './rankingRecords';

/** A link that was sent longer ago is not offered to the headset any more. */
export const sendDays = 7;

/** Without letters and digits that look alike. There are 32, so every byte gives one with equal chance. */
const codeLetters = 'abcdefghjklmnpqrstuvwxyz23456789';
const codeLength = 12;
const codePattern = new RegExp(`^[${codeLetters}]{${codeLength}}$`);
const beatersShown = 10;
const day = 86_400_000;

const isRaceable = `user.suspended != true AND verification != 'rejected' AND ${isWatchable}
	AND type::record('rankingPlayer', record::id(user)).excluded = false`;

interface LinkRow {
	id: RecordId;
	user: RecordId;
	play: RecordId;
	createdAt: { toDate(): Date };
}

type LinkedPlay = PlayRow & { playerName: string; recording: string };

interface FoundLink {
	link: LinkRow;
	play: LinkedPlay;
	characteristic: string;
	difficulty: string;
}

export interface SentDare {
	dare: ScoreDare;
	/** ISO 8601 */
	sentAt: string;
}

function linkRecord(code: string): RecordId {
	return new RecordId('scoreLink', code);
}

export function sendRecord(userId: string): RecordId {
	return new RecordId('scoreLinkSend', userId);
}

function newCode(): string {
	return [...randomBytes(codeLength)]
		.map((byte) => codeLetters[byte % codeLetters.length])
		.join('');
}

function toDare({ link, play, characteristic, difficulty }: FoundLink): ScoreDare {
	return {
		code: idOf(link.id),
		playId: idOf(play.id),
		playerId: idOf(play.user),
		playerName: play.playerName,
		levelId: idOf(play.level),
		characteristic,
		difficulty,
		score: play.score,
		accuracy: play.accuracy
	};
}

export class ScoreLinks {
	constructor(
		private readonly surreal: Surreal,
		private readonly storage: BlobStorage,
		private readonly now: () => Date
	) {}

	/** Resolves to the code of the link of one of the player's own plays. */
	async create(userId: string, playId: string): Promise<string> {
		const play = await this.raceablePlay(playRecord(playId));
		if (!play || idOf(play.user) !== userId || !(await this.chartOf(play))) {
			throw new RequestError(404, 'There is no replay of yours to share here.');
		}
		const known = await queryFirst<LinkRow>(
			this.surreal,
			surql`SELECT * FROM scoreLink WHERE play = ${play.id}`
		);
		if (known) return idOf(known.id);
		const code = newCode();
		const link = { user: userRecord(userId), play: play.id };
		await this.surreal.query(surql`CREATE ${linkRecord(code)} CONTENT ${link}`);
		return code;
	}

	async remove(userId: string, code: string): Promise<void> {
		const link = await this.linkOf(code);
		if (!link || idOf(link.user) !== userId) {
			throw new RequestError(404, 'There is no such link.');
		}
		await this.surreal.query(surql`DELETE scoreLinkSend WHERE link = ${link.id}`);
		await this.surreal.query(surql`DELETE ${link.id}`);
	}

	async listOf(userId: string): Promise<OwnScoreLink[]> {
		const rows = await queryRows<OwnScoreLink & { createdAt: unknown }>(
			this.surreal,
			surql`SELECT record::id(id) AS code, play.level.title AS levelTitle,
				play.chart.difficulty AS difficulty, play.score AS score, createdAt FROM scoreLink
				WHERE user = ${userRecord(userId)} ORDER BY createdAt DESC`
		);
		return rows.map(({ code, levelTitle, difficulty, score }) => ({
			code,
			levelTitle,
			difficulty,
			score
		}));
	}

	/** Nothing for a link that does not work, or not for this viewer. */
	async find(code: string, viewerId?: string): Promise<ScoreDare | undefined> {
		const found = await this.lookUp(code, viewerId);
		return found && toDare(found);
	}

	async replay(code: string, viewerId?: string): Promise<Uint8Array | undefined> {
		const found = await this.lookUp(code, viewerId);
		if (!found) return undefined;
		return this.storage.get(found.play.recording);
	}

	/** Only what the leaderboard shows anyway. */
	async beatenBy(code: string, viewerId?: string): Promise<DareBeater[]> {
		const found = await this.lookUp(code, viewerId);
		if (!found) return [];
		const { link, play } = found;
		const hidden = await this.blockedWith(idOf(play.user));
		if (viewerId !== undefined) {
			for (const id of await this.blockedWith(viewerId)) hidden.add(id);
		}
		const better = await queryRows<PlayRow & { playerName: string }>(
			this.surreal,
			surql`SELECT *, user.name AS playerName FROM play WHERE chart = ${play.chart}
				AND isBest = true AND user.suspended != true AND user != ${play.user}
				AND score > ${play.score} AND receivedAt > ${link.createdAt}
				ORDER BY score DESC, receivedAt ASC`
		);
		return better
			.filter(({ user }) => !hidden.has(idOf(user)))
			.slice(0, beatersShown)
			.map(({ user, playerName, score, accuracy }) => ({
				playerId: idOf(user),
				playerName,
				score,
				accuracy
			}));
	}

	/** Takes the place of what the account sent before. */
	async send(userId: string, code: string): Promise<void> {
		const found = await this.lookUp(code, userId);
		if (!found) throw new RequestError(404, 'There is no such link.');
		const sent = { user: userRecord(userId), link: found.link.id, sentAt: this.now() };
		await this.surreal.query(surql`UPSERT ${sendRecord(userId)} CONTENT ${sent}`);
	}

	async sentTo(userId: string): Promise<SentDare | undefined> {
		const oldest = new Date(this.now().getTime() - sendDays * day);
		const sent = await queryFirst<{ link: RecordId; sentAt: { toDate(): Date } }>(
			this.surreal,
			surql`SELECT link, sentAt FROM ${sendRecord(userId)} WHERE sentAt > ${oldest}`
		);
		if (!sent) return undefined;
		const found = await this.lookUp(idOf(sent.link), userId);
		if (!found) return undefined;
		return { dare: toDare(found), sentAt: sent.sentAt.toDate().toISOString() };
	}

	private async linkOf(code: string): Promise<LinkRow | undefined> {
		if (!codePattern.test(code)) return undefined;
		return queryFirst<LinkRow>(this.surreal, surql`SELECT * FROM ${linkRecord(code)}`);
	}

	private async lookUp(code: string, viewerId?: string): Promise<FoundLink | undefined> {
		const link = await this.linkOf(code);
		if (!link) return undefined;
		if (viewerId !== undefined) {
			const blocked = await this.blockedWith(viewerId);
			if (blocked.has(idOf(link.user))) return undefined;
		}
		const play = await this.raceablePlay(link.play);
		if (!play) return undefined;
		const chart = await this.chartOf(play);
		return chart && { link, play, ...chart };
	}

	private async raceablePlay(play: RecordId): Promise<LinkedPlay | undefined> {
		return queryFirst<LinkedPlay>(
			this.surreal,
			surql`SELECT *, user.name AS playerName FROM ${play} WHERE `.append(
				new BoundQuery(isRaceable)
			)
		);
	}

	private async chartOf({ chart }: PlayRow) {
		return queryFirst<{ characteristic: string; difficulty: string }>(
			this.surreal,
			surql`SELECT characteristic, difficulty FROM ${chart} WHERE `.append(new BoundQuery(isOnSite))
		);
	}

	/** Those whom the player blocks and those who block the player. */
	private async blockedWith(userId: string): Promise<Set<string>> {
		const user = userRecord(userId);
		const blocked = await queryRows<RecordId>(
			this.surreal,
			surql`SELECT VALUE blocked FROM playerBlock WHERE blocker = ${user}`
		);
		const blockers = await queryRows<RecordId>(
			this.surreal,
			surql`SELECT VALUE blocker FROM playerBlock WHERE blocked = ${user}`
		);
		return new Set([...blocked, ...blockers].map(idOf));
	}
}
