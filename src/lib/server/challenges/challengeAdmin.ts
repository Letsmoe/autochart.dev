/** Planning and removing challenges, together with their songs. */
import { surql, type Surreal } from 'surrealdb';
import { logDecision, type Decision } from '#lib/server/moderation/moderation.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { songExtension } from '#lib/server/songs/audioFormat.ts';
import type { AccountSongFiles } from '#lib/server/songs/accountSongFiles.ts';
import { listenTo, type SongSound } from '#lib/server/songs/mediaTools.ts';
import { ToolFailure } from '#lib/server/songs/runTool.ts';
import { createLock } from '#lib/server/storage/lock.ts';
import { levelLimits } from '#lib/shared/catalogue.ts';
import { challengeTitleLength, overlaps, type ChallengeTimes } from '#lib/shared/challenges.ts';
import { formText } from '#lib/shared/formText.ts';
import { parseSongRights, type SongRights } from '#lib/server/levels/levelInput.ts';
import { challengeRecord, findChallenge, listChallenges } from './challengeRecords';

export interface ChallengeInput extends ChallengeTimes, SongRights {
	title: string;
	songName: string;
	songAuthorName: string;
}

const songNameLength = 100;

function requiredText(form: FormData, name: string, label: string, length: number): string {
	const value = formText(form, name).trim();
	if (!value || value.length > length) {
		throw new RequestError(400, `${label} needs 1 to ${length} characters.`);
	}
	return value;
}

/** The fields of the browser hold no zone; they are read as UTC, as the site writes times. */
function requiredTime(form: FormData, name: string): Date {
	const time = new Date(`${formText(form, name)}Z`);
	if (Number.isNaN(time.getTime())) throw new RequestError(400, 'Fill in all three times.');
	return time;
}

export function parseChallengeInput(form: FormData): ChallengeInput {
	return {
		title: requiredText(form, 'title', 'The title', challengeTitleLength),
		songName: requiredText(form, 'songName', 'The song name', songNameLength),
		songAuthorName: requiredText(form, 'songAuthorName', 'The artist', songNameLength),
		...parseSongRights(form),
		mappingStartsAt: requiredTime(form, 'mappingStartsAt'),
		mappingEndsAt: requiredTime(form, 'mappingEndsAt'),
		votingEndsAt: requiredTime(form, 'votingEndsAt')
	};
}

function assertTimes(times: ChallengeTimes, now: Date): void {
	if (times.mappingEndsAt <= times.mappingStartsAt) {
		throw new RequestError(400, 'Mapping has to end after it starts.');
	}
	if (times.votingEndsAt <= times.mappingEndsAt) {
		throw new RequestError(400, 'Voting has to end after mapping.');
	}
	if (times.mappingEndsAt <= now) throw new RequestError(400, 'Mapping would be over already.');
}

async function soundOf(song: Uint8Array): Promise<SongSound> {
	try {
		return await listenTo(song);
	} catch (error) {
		if (error instanceof ToolFailure) throw new RequestError(422, 'This file holds no music.');
		throw error;
	}
}

async function inspectSong(song: Uint8Array) {
	if (song.length > levelLimits.archiveBytes) {
		throw new RequestError(413, 'The song may be up to 40 MB.');
	}
	const extension = songExtension(song);
	if (!extension) throw new RequestError(422, 'This is no song file.');
	const sound = await soundOf(song);
	const { shortestSongSeconds, songSeconds } = levelLimits;
	if (sound.durationSeconds < shortestSongSeconds || sound.durationSeconds > songSeconds) {
		throw new RequestError(422, 'The song is too short or too long for a level.');
	}
	return { extension, ...sound };
}

export class ChallengeAdmin {
	/** Keeps two from being planned into the same time at once. */
	private readonly withPlanningLock = createLock();

	constructor(
		private readonly surreal: Surreal,
		private readonly songFiles: AccountSongFiles,
		private readonly isRecordingRefused: (fingerprint: Uint32Array) => Promise<boolean>,
		private readonly clock: () => Date
	) {}

	/** Resolves to the id of the new challenge. */
	async create(
		decision: Omit<Decision, 'targetId'>,
		input: ChallengeInput,
		song: Uint8Array
	): Promise<string> {
		assertTimes(input, this.clock());
		const { extension, fingerprint, durationSeconds } = await inspectSong(song);
		if (await this.isRecordingRefused(fingerprint)) {
			throw new RequestError(409, 'This song may not be uploaded to the site.');
		}
		const id = crypto.randomUUID().replaceAll('-', '').slice(0, 20);
		const { buffer, byteOffset, byteLength } = fingerprint;
		const content = {
			...input,
			songExtension: extension,
			durationSeconds,
			fingerprint: new Uint8Array(buffer, byteOffset, byteLength)
		};
		await this.withPlanningLock(async () => {
			await this.assertFree(input);
			await this.songFiles.withLock(async () => {
				const songHash = await this.songFiles.put(song);
				await this.surreal.query(
					surql`CREATE ${challengeRecord(id)} CONTENT ${{ ...content, songHash }}`
				);
			});
		});
		await this.surreal.query(
			logDecision({ ...decision, targetId: id }, 'create challenge', input.title)
		);
		return id;
	}

	/** With all entries and votes. */
	async remove(decision: Decision): Promise<void> {
		const challenge = await findChallenge(this.surreal, decision.targetId);
		if (!challenge) throw new RequestError(404, 'There is no such challenge.');
		const record = challengeRecord(challenge.id);
		await this.surreal.query(surql`DELETE challengeVote WHERE challenge = ${record}`);
		await this.surreal.query(surql`DELETE challengeEntry WHERE challenge = ${record}`);
		await this.songFiles.withLock(async () => {
			await this.songFiles.removeUnlessShared(challenge.songHash, [record]);
			await this.surreal.query(surql`DELETE ${record}`);
		});
		await this.surreal.query(logDecision(decision, 'delete challenge', challenge.title));
	}

	private async assertFree(times: ChallengeTimes): Promise<void> {
		const planned = await listChallenges(this.surreal);
		const taken = planned.find((other) => overlaps(times, other));
		if (taken) throw new RequestError(409, `These times overlap with “${taken.title}”.`);
	}
}
