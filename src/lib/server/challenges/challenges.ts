/**
 * Entries and votes of the weekly challenge. An entry is a level; its files cannot change once mapping is over,
 * so what people vote on stays as it was entered.
 */
import { RecordId, surql, type Surreal } from 'surrealdb';
import { queryFirst, queryRows, retryOnConflict } from '#lib/server/db/client.ts';
import type { LevelDetails } from '#lib/server/levels/levelInput.ts';
import {
	findLevel,
	levelRecord,
	selectLevels,
	userRecord,
	type LevelRow
} from '#lib/server/levels/levelRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { isSameRecording } from '#lib/server/songs/fingerprint.ts';
import { songRecord } from '#lib/server/songs/songLibrary.ts';
import {
	phaseAt,
	shuffled,
	songDurationTolerance,
	winnersOf,
	type ChallengePhase
} from '#lib/shared/challenges.ts';
import {
	challengeRecord,
	findChallenge,
	findCurrentChallenge,
	type Challenge
} from './challengeRecords';

/** What of a level decides whether it may be entered. */
export interface EntrySong {
	fingerprint: Uint32Array;
	durationSeconds: number;
}

export interface EntryContent {
	aiGenerated: boolean;
	song: EntrySong;
}

/** A level that is entered while it is published. */
export interface Admission {
	check(content: EntryContent): void;
	record(levelId: string): Promise<void>;
}

export interface Standing {
	phase: ChallengePhase;
	/** In the order to show them. */
	entries: LevelRow[];
	/** By level id; empty until voting ended. */
	votes: Map<string, number>;
	winners: string[];
}

const visibilityRefusal = 'Only public levels can be entered.';

function songProblem(
	challenge: Challenge,
	{ aiGenerated, song }: EntryContent
): string | undefined {
	if (aiGenerated) return 'Levels with the AI label cannot be entered.';
	const difference = Math.abs(song.durationSeconds - challenge.durationSeconds);
	const isSame =
		difference <= songDurationTolerance && isSameRecording(challenge.fingerprint, song.fingerprint);
	if (!isSame) return 'This is not the song of the challenge.';
	return undefined;
}

function assertQualifies(challenge: Challenge, content: EntryContent): void {
	const problem = songProblem(challenge, content);
	if (problem) throw new RequestError(422, problem);
}

/** One record for each account and challenge, so a second one replaces the first. */
function ownRecord(table: string, challengeId: string, userId: string): RecordId {
	return new RecordId(table, `${challengeId}_${userId}`);
}

export class Challenges {
	constructor(
		private readonly surreal: Surreal,
		private readonly clock: () => Date,
		/** Keeps the files of levels from changing meanwhile. */
		private readonly withLevelLock: <Result>(run: () => Promise<Result>) => Promise<Result>
	) {}

	phaseOf(challenge: Challenge): ChallengePhase {
		return phaseAt(challenge, this.clock());
	}

	current(): Promise<Challenge | undefined> {
		return findCurrentChallenge(this.surreal, this.clock());
	}

	/** Those that started, for visitors. */
	async find(id: string): Promise<Challenge | undefined> {
		const challenge = await findChallenge(this.surreal, id);
		if (!challenge || this.phaseOf(challenge) === 'upcoming') return undefined;
		return challenge;
	}

	async standing(challenge: Challenge, seed: string): Promise<Standing> {
		const phase = this.phaseOf(challenge);
		const entries = shuffled(await this.entriesOf(challenge.id), seed);
		if (phase !== 'results') return { phase, entries, votes: new Map(), winners: [] };
		const counted = await this.countVotes(challenge.id);
		const votes = new Map(entries.map((level) => [level.id, counted.get(level.id) || 0]));
		entries.sort((first, second) => (votes.get(second.id) || 0) - (votes.get(first.id) || 0));
		return { phase, entries, votes, winners: winnersOf(votes) };
	}

	/** Why the stored level cannot be entered, if it cannot. */
	async refusalFor(challenge: Challenge, level: LevelRow): Promise<string | undefined> {
		if (level.visibility !== 'public' || level.moderation !== 'visible') return visibilityRefusal;
		if (level.takenDown || level.filesPurged) return visibilityRefusal;
		const song = await this.songOf(level.songHash);
		return songProblem(challenge, { aiGenerated: level.aiGenerated, song });
	}

	/** Enters a published level of the user, or replaces their entry with it. */
	async enter(userId: string, challengeId: string, levelId: string): Promise<void> {
		await this.withLevelLock(async () => {
			const challenge = await this.openForEntries(challengeId);
			const level = await findLevel(this.surreal, levelId);
			if (!level || level.ownerId !== userId) {
				throw new RequestError(404, 'There is no such level among yours.');
			}
			const refusal = await this.refusalFor(challenge, level);
			if (refusal) throw new RequestError(422, refusal);
			await this.saveEntry(challenge.id, userId, level.id);
		});
	}

	/** Checked before anything of the level is stored, so a refusal publishes nothing. */
	async admission(userId: string, challengeId: string, details: LevelDetails): Promise<Admission> {
		const challenge = await this.openForEntries(challengeId);
		if (details.visibility !== 'public') throw new RequestError(422, visibilityRefusal);
		return {
			check: (content) => assertQualifies(challenge, content),
			record: (levelId) => this.saveEntry(challenge.id, userId, levelId)
		};
	}

	async withdraw(userId: string, challengeId: string): Promise<void> {
		const challenge = await this.openForEntries(challengeId);
		await this.surreal.query(surql`DELETE ${ownRecord('challengeEntry', challenge.id, userId)}`);
	}

	/** The id of the level the user entered. */
	async entryOf(userId: string, challengeId: string): Promise<string | undefined> {
		return this.chosenLevel(ownRecord('challengeEntry', challengeId, userId));
	}

	async voteOf(userId: string, challengeId: string): Promise<string | undefined> {
		return this.chosenLevel(ownRecord('challengeVote', challengeId, userId));
	}

	/** For the current challenge. Voting again moves the vote. */
	async vote(userId: string, levelId: string): Promise<void> {
		const challenge = await this.current();
		if (!challenge || this.phaseOf(challenge) !== 'voting') {
			throw new RequestError(409, 'There is nothing to vote on now.');
		}
		await this.assertMayVote(userId);
		const entries = await this.entriesOf(challenge.id);
		const level = entries.find((entry) => entry.id === levelId);
		if (!level) throw new RequestError(404, 'This level is not among the entries.');
		if (level.ownerId === userId) {
			throw new RequestError(403, 'You cannot vote for your own level.');
		}
		await this.saveChoice('challengeVote', challenge.id, userId, level.id);
	}

	/** Refuses a new version that an entry could not be replaced with. */
	async assertReplaceable(levelId: string, content: EntryContent): Promise<void> {
		for (const challenge of await this.challengesWith(levelId)) {
			const phase = this.phaseOf(challenge);
			if (phase === 'results') continue;
			if (phase === 'voting') {
				throw new RequestError(409, 'This level is in a vote. Its files can change after it.');
			}
			const problem = songProblem(challenge, content);
			if (problem) throw new RequestError(409, `${problem} Withdraw the level first.`);
		}
	}

	async removeLevel(levelId: string): Promise<void> {
		const level = levelRecord(levelId);
		await this.surreal.query(surql`DELETE challengeVote WHERE level = ${level}`);
		await this.surreal.query(surql`DELETE challengeEntry WHERE level = ${level}`);
	}

	async removeAllOf(userId: string): Promise<void> {
		const user = userRecord(userId);
		await this.surreal.query(surql`DELETE challengeVote WHERE user = ${user}`);
		await this.surreal.query(surql`DELETE challengeEntry WHERE user = ${user}`);
	}

	private async openForEntries(challengeId: string): Promise<Challenge> {
		const challenge = await this.find(challengeId);
		if (!challenge) throw new RequestError(404, 'There is no such challenge.');
		if (this.phaseOf(challenge) !== 'mapping') {
			throw new RequestError(409, 'Mapping for this challenge is over.');
		}
		return challenge;
	}

	private async assertMayVote(userId: string): Promise<void> {
		const account = await queryFirst<{ emailVerified: boolean; suspended: boolean }>(
			this.surreal,
			surql`SELECT emailVerified, suspended FROM ${userRecord(userId)}`
		);
		if (!account || !account.emailVerified) {
			throw new RequestError(403, 'Confirm your mail address first.');
		}
		if (account.suspended) throw new RequestError(403, 'This account is suspended.');
	}

	private saveEntry(challengeId: string, userId: string, levelId: string): Promise<void> {
		return this.saveChoice('challengeEntry', challengeId, userId, levelId);
	}

	private async saveChoice(
		table: string,
		challengeId: string,
		userId: string,
		levelId: string
	): Promise<void> {
		const record = ownRecord(table, challengeId, userId);
		const content = {
			challenge: challengeRecord(challengeId),
			user: userRecord(userId),
			level: levelRecord(levelId),
			updatedAt: this.clock()
		};
		await retryOnConflict(async () => {
			await this.surreal.query(surql`UPSERT ${record} CONTENT ${content}`);
		});
	}

	private async chosenLevel(record: RecordId): Promise<string | undefined> {
		const row = await queryFirst<{ levelId: string }>(
			this.surreal,
			surql`SELECT record::id(level) AS levelId FROM ${record}`
		);
		if (!row) return undefined;
		return row.levelId;
	}

	/** Without the levels that are not public any more and those of suspended accounts. */
	private async entriesOf(challengeId: string): Promise<LevelRow[]> {
		const entered = await queryRows<RecordId>(
			this.surreal,
			surql`SELECT VALUE level FROM challengeEntry
				WHERE challenge = ${challengeRecord(challengeId)}`
		);
		const query = selectLevels().append(surql` WHERE id IN ${entered}
			AND visibility = 'public' AND moderation = 'visible' AND takenDown = false
			AND filesPurged = false AND owner.suspended != true`);
		return queryRows<LevelRow>(this.surreal, query);
	}

	private async countVotes(challengeId: string): Promise<Map<string, number>> {
		const counts = await queryRows<{ levelId: string; votes: number }>(
			this.surreal,
			surql`SELECT record::id(level) AS levelId, count() AS votes FROM challengeVote
				WHERE challenge = ${challengeRecord(challengeId)} AND user.suspended != true
				GROUP BY levelId`
		);
		return new Map(counts.map(({ levelId, votes }) => [levelId, votes]));
	}

	private async challengesWith(levelId: string): Promise<Challenge[]> {
		const ids = await queryRows<string>(
			this.surreal,
			surql`SELECT VALUE record::id(challenge) FROM challengeEntry
				WHERE level = ${levelRecord(levelId)}`
		);
		const found = await Promise.all(ids.map((id) => findChallenge(this.surreal, id)));
		return found.filter((challenge) => challenge !== undefined);
	}

	/** Every published level's song is known by its hash. */
	private async songOf(songHash: string): Promise<EntrySong> {
		const song = await queryFirst<{ fingerprint: ArrayBuffer; durationSeconds: number }>(
			this.surreal,
			surql`SELECT fingerprint, durationSeconds FROM ${songRecord(songHash)}`
		);
		if (!song) throw new RequestError(409, 'The song of this level is not known.');
		return {
			fingerprint: new Uint32Array(song.fingerprint),
			durationSeconds: song.durationSeconds
		};
	}
}
