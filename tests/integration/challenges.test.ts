import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { surql, type Surreal } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ChallengeAdmin, type ChallengeInput } from '#lib/server/challenges/challengeAdmin.ts';
import { findChallenge, type Challenge } from '#lib/server/challenges/challengeRecords.ts';
import { Challenges } from '#lib/server/challenges/challenges.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
import type { LevelDetails } from '#lib/server/levels/levelInput.ts';
import { levelRecord, userRecord } from '#lib/server/levels/levelRecords.ts';
import { LevelService } from '#lib/server/levels/levelService.ts';
import { setLevelModeration } from '#lib/server/moderation/moderation.ts';
import { AccountSongFiles } from '#lib/server/songs/accountSongFiles.ts';
import { createFileStorage, type BlobStorage } from '#lib/server/storage/blobStorage.ts';
import { Staydown } from '#lib/server/takedowns/staydown.ts';
import { createLevelUpload, ownSong } from '../support/levelFixture';
import { makeSong } from '../support/songs';
import { createTestDatabase } from '../support/testDatabase';

const challengeSongName = 'Challenge Tune';
const day = (number: number) => new Date(Date.UTC(2030, 0, number));

let surreal: Surreal;
let remove: () => Promise<void>;
let directory: string;
let storage: BlobStorage;
let levels: LevelService;
let challenges: Challenges;
let admin: ChallengeAdmin;
let now = day(1);
let boss: SessionUser;
let mia: SessionUser;
let ben: SessionUser;
let zoe: SessionUser;
let challengeId: string;

async function createUser(id: string, role = 'user', emailVerified = true): Promise<SessionUser> {
	const user = { name: id, email: `${id}@example.org`, role, emailVerified };
	const stored = { ...user, createdAt: new Date(), updatedAt: new Date() };
	await surreal.query(surql`CREATE ${userRecord(id)} CONTENT ${stored}`);
	return { ...user, id, suspended: false };
}

function details(changes: Partial<LevelDetails> = {}): LevelDetails {
	const plain = { title: 'Entry', description: '', tags: [], ...ownSong };
	return { ...plain, visibility: 'public', ...changes };
}

/** A level of the challenge's song, told apart by its number of notes. */
function entryUpload(noteCount = 40): Uint8Array {
	return createLevelUpload({ songName: challengeSongName, noteCount });
}

function input(changes: Partial<ChallengeInput> = {}): ChallengeInput {
	return {
		title: 'Week one',
		songName: challengeSongName,
		songAuthorName: 'Fixture Artist',
		...ownSong,
		mappingStartsAt: day(1),
		mappingEndsAt: day(8),
		votingEndsAt: day(12),
		...changes
	};
}

function plan(changes: Partial<ChallengeInput> = {}): Promise<string> {
	const decision = { admin: boss, note: '' };
	return admin.create(decision, input(changes), makeSong(challengeSongName));
}

async function challenge(): Promise<Challenge> {
	const found = await findChallenge(surreal, challengeId);
	if (!found) throw new Error('The challenge is missing');
	return found;
}

async function publishEntry(user: SessionUser, noteCount = 40): Promise<string> {
	const id = await levels.publish(user, details(), entryUpload(noteCount));
	await challenges.enter(user.id, challengeId, id);
	return id;
}

async function entryIds(): Promise<string[]> {
	const { entries } = await challenges.standing(await challenge(), 'seed');
	return entries.map((level) => level.id).sort();
}

async function count(table: 'challengeEntry' | 'challengeVote'): Promise<number> {
	const query = `SELECT VALUE id FROM ${table}`;
	const [rows] = await surreal.query<[unknown[]]>(query);
	return rows.length;
}

beforeAll(async () => {
	({ surreal, remove } = await createTestDatabase());
	await runMigrations(surreal);
	directory = await mkdtemp(join(tmpdir(), 'autochart-challenges-'));
	storage = createFileStorage(directory);
	const staydown = new Staydown(surreal, () => now);
	challenges = new Challenges(
		surreal,
		() => now,
		(run) => levels.whileLocked(run)
	);
	levels = new LevelService(surreal, storage, staydown, (id) => challenges.removeLevel(id), {
		beforeReplace: (id, content) => challenges.assertReplaceable(id, content)
	});
	admin = new ChallengeAdmin(
		surreal,
		new AccountSongFiles(surreal, storage),
		(fingerprint) => levels.isRecordingRefused(fingerprint),
		() => now
	);
	boss = await createUser('boss', 'admin');
	mia = await createUser('mia');
	ben = await createUser('ben');
	zoe = await createUser('zoe');
});

afterAll(async () => {
	await remove();
	await rm(directory, { recursive: true, force: true });
});

describe('weekly challenge', () => {
	let miaLevel: string;
	let benLevel: string;

	it('is planned without overlapping another', async () => {
		challengeId = await plan();
		await expect(
			plan({ mappingStartsAt: day(11), mappingEndsAt: day(14), votingEndsAt: day(15) })
		).rejects.toThrow('overlap');
		await expect(plan({ mappingEndsAt: day(1) })).rejects.toThrow('after it starts');
		const next = { mappingStartsAt: day(12), mappingEndsAt: day(19), votingEndsAt: day(22) };
		const planned = await plan({ title: 'Week two', ...next });
		expect(await challenges.find(planned)).toBeUndefined();
		expect((await challenges.current())?.id).toBe(challengeId);
	});

	it('takes only public handmade levels of its song', async () => {
		const other = await levels.publish(zoe, details(), createLevelUpload({ songName: 'Other' }));
		await expect(challenges.enter(zoe.id, challengeId, other)).rejects.toThrow('not the song');
		const unlisted = details({ visibility: 'unlisted' });
		const hidden = await levels.publish(zoe, unlisted, entryUpload(30));
		await expect(challenges.enter(zoe.id, challengeId, hidden)).rejects.toThrow('public');
		await surreal.query(surql`UPDATE ${levelRecord(hidden)}
			SET visibility = 'public', aiGenerated = true`);
		await expect(challenges.enter(zoe.id, challengeId, hidden)).rejects.toThrow('AI label');
		await expect(challenges.enter(mia.id, challengeId, other)).rejects.toThrow('among yours');
		expect(await count('challengeEntry')).toBe(0);
	});

	it('publishes nothing when the entry is refused', async () => {
		const before = await surreal.query<[unknown[]]>(surql`SELECT VALUE id FROM level`);
		const admission = await challenges.admission(mia.id, challengeId, details());
		const upload = createLevelUpload({ songName: 'Another' });
		await expect(levels.publish(mia, details(), upload, admission)).rejects.toThrow('not the song');
		const after = await surreal.query<[unknown[]]>(surql`SELECT VALUE id FROM level`);
		expect(after[0].length).toBe(before[0].length);
	});

	it('holds one entry per account, which can be replaced and withdrawn', async () => {
		const admission = await challenges.admission(mia.id, challengeId, details());
		const first = await levels.publish(mia, details(), entryUpload(41), admission);
		miaLevel = await publishEntry(mia, 42);
		expect(await entryIds()).toEqual([miaLevel]);
		expect(first).not.toBe(miaLevel);
		await challenges.withdraw(mia.id, challengeId);
		expect(await entryIds()).toEqual([]);
		await challenges.enter(mia.id, challengeId, miaLevel);
		benLevel = await publishEntry(ben, 43);
		expect(await entryIds()).toEqual([miaLevel, benLevel].sort());
	});

	it('refuses a new version of an entry with another song', async () => {
		const other = createLevelUpload({ songName: 'Swapped' });
		await expect(levels.replace(ben, benLevel, details(), other)).rejects.toThrow('Withdraw');
		await levels.replace(ben, benLevel, details(), entryUpload(44));
		await expect(challenges.vote(zoe.id, miaLevel)).rejects.toThrow('nothing to vote');
	});

	it('keeps the files of entries while the vote runs', async () => {
		now = day(9);
		await expect(levels.replace(ben, benLevel, details(), entryUpload(45))).rejects.toThrow(
			'in a vote'
		);
		await expect(challenges.withdraw(ben.id, challengeId)).rejects.toThrow('over');
	});

	it('counts one vote per confirmed account and shows them only afterwards', async () => {
		const unconfirmed = await createUser('new', 'user', false);
		await expect(challenges.vote(unconfirmed.id, miaLevel)).rejects.toThrow('Confirm');
		await expect(challenges.vote(mia.id, miaLevel)).rejects.toThrow('your own');
		await challenges.vote(zoe.id, miaLevel);
		await challenges.vote(zoe.id, benLevel);
		await challenges.vote(boss.id, benLevel);
		await challenges.vote(mia.id, benLevel);
		await challenges.vote(ben.id, miaLevel);
		await challenges.vote(boss.id, miaLevel);
		expect(await count('challengeVote')).toBe(4);
		const running = await challenges.standing(await challenge(), 'seed');
		expect(running.votes.size).toBe(0);
		expect(running.winners).toEqual([]);
	});

	it('names every level with the most votes', async () => {
		now = day(12);
		const standing = await challenges.standing(await challenge(), 'seed');
		expect(standing.votes.get(miaLevel)).toBe(2);
		expect(standing.votes.get(benLevel)).toBe(2);
		expect(standing.winners.sort()).toEqual([miaLevel, benLevel].sort());
	});

	it('leaves out hidden levels and suspended accounts', async () => {
		await surreal.query(surql`UPDATE ${userRecord('zoe')} SET suspended = true`);
		let standing = await challenges.standing(await challenge(), 'seed');
		expect(standing.winners).toEqual([miaLevel]);
		const decision = { admin: boss, targetId: miaLevel, note: '' };
		await setLevelModeration(surreal, decision, 'hidden');
		standing = await challenges.standing(await challenge(), 'seed');
		expect(standing.winners).toEqual([benLevel]);
		await setLevelModeration(surreal, decision, 'visible');
	});

	it('forgets votes and entries with their level or account', async () => {
		await levels.delete(ben, benLevel);
		expect(await entryIds()).toEqual([miaLevel]);
		expect(await count('challengeVote')).toBe(2);
		await challenges.removeAllOf(boss.id);
		expect(await count('challengeVote')).toBe(1);
		await challenges.removeAllOf(mia.id);
		expect(await count('challengeEntry')).toBe(0);
	});

	it('is deleted with its song', async () => {
		const { songHash } = await challenge();
		const planned = await surreal.query<[string[]]>(
			surql`SELECT VALUE record::id(id) FROM challenge WHERE title = 'Week two'`
		);
		await admin.remove({ admin: boss, targetId: planned[0][0], note: '' });
		expect(await storage.get(songHash)).toBeDefined();
		await admin.remove({ admin: boss, targetId: challengeId, note: '' });
		expect(await storage.get(songHash)).toBeUndefined();
	});
});
