import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RecordId, surql, type Surreal } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { withoutSongTags } from '#lib/level/oggTags.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { migrations } from '#lib/server/db/migrations/index.ts';
import { Headsets, linkMinutes } from '#lib/server/headsets/headsets.ts';
import { HeadsetSongs } from '#lib/server/headsets/headsetSongs.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { LevelsInProgress } from '#lib/server/levels/levelsInProgress.ts';
import { ProgressSongs } from '#lib/server/levels/progressSongs.ts';
import { AccountSongFiles } from '#lib/server/songs/accountSongFiles.ts';
import {
	createFileStorage,
	hashContent,
	type BlobStorage
} from '#lib/server/storage/blobStorage.ts';
import { headsetLimits } from '#lib/shared/headsets.ts';
import { newProgressId } from '#lib/shared/levelsInProgress.ts';
import { createLevelUpload } from '../support/levelFixture';
import { makeSong } from '../support/songs';
import { createTestDatabase } from '../support/testDatabase';

let surreal: Surreal;
let remove: () => Promise<void>;
let directory: string;
let storage: BlobStorage;
let isBlocked = false;
let headsets: Headsets;
let songs: HeadsetSongs;
let levels: LevelsInProgress;

async function createUser(id: string): Promise<SessionUser> {
	const user = { name: id, email: `${id}@example.org`, role: 'user', emailVerified: true };
	const stored = { ...user, createdAt: new Date(), updatedAt: new Date() };
	await surreal.query(surql`CREATE ${userRecord(id)} CONTENT ${stored}`);
	return { ...user, id, suspended: false };
}

async function linkHeadset(ownerId: string): Promise<string> {
	const { code, secret } = await headsets.startLink();
	await headsets.approve(ownerId, code);
	const claimed = await headsets.claim(secret);
	if (!claimed) throw new Error('The headset was not linked');
	return claimed.token;
}

beforeAll(async () => {
	({ surreal, remove } = await createTestDatabase());
	await runMigrations(surreal);
	directory = await mkdtemp(join(tmpdir(), 'autochart-headsets-'));
	storage = createFileStorage(directory);
	const files = new AccountSongFiles(surreal, storage);
	headsets = new Headsets(surreal);
	songs = new HeadsetSongs(surreal, files, () => Promise.resolve(isBlocked));
	levels = new LevelsInProgress(
		surreal,
		new ProgressSongs(surreal, files, () => Promise.resolve(false))
	);
});

afterAll(async () => {
	await remove();
	await rm(directory, { recursive: true, force: true });
});

describe('linking a headset', () => {
	it('gives the headset a token once its owner entered the code', async () => {
		await createUser('linker');
		const { code, secret } = await headsets.startLink();
		expect(await headsets.claim(secret)).toBeUndefined();

		const typed = ` ${code.slice(0, 4).toLowerCase()}-${code.slice(4)} `;
		await headsets.approve('linker', typed);
		const claimed = await headsets.claim(secret);

		expect(claimed?.owner).toEqual({ id: 'linker', name: 'linker' });
		expect(await headsets.ownerOf(claimed?.token || '')).toEqual(claimed?.owner);
		await expect(headsets.claim(secret)).rejects.toMatchObject({ status: 410 });
		expect(await headsets.list('linker')).toHaveLength(1);
	});

	it('takes a code only once and not after its time', async () => {
		await createUser('late');
		await createUser('thief');
		const first = await headsets.startLink();
		await headsets.approve('late', first.code);
		await expect(headsets.approve('thief', first.code)).rejects.toMatchObject({ status: 404 });

		const longAgo = vi.spyOn(Date, 'now').mockReturnValue(Date.now() - (linkMinutes + 1) * 60_000);
		const second = await headsets.startLink();
		longAgo.mockRestore();
		await expect(headsets.approve('late', second.code)).rejects.toMatchObject({ status: 404 });
		await expect(headsets.claim(second.secret)).rejects.toMatchObject({ status: 410 });
	});

	it('stores neither secrets nor tokens', async () => {
		await createUser('careful');
		const waiting = await headsets.startLink();
		const token = await linkHeadset('careful');
		const stored = JSON.stringify([
			await surreal.query(surql`SELECT * FROM headsetLink`),
			await surreal.query(surql`SELECT * FROM headset`)
		]);

		expect(stored).toContain(waiting.code);
		expect(stored).not.toContain(waiting.secret);
		expect(stored).not.toContain(token);
	});

	it('ends when the owner or the headset unlinks it', async () => {
		await createUser('leaver');
		await createUser('meddler');
		const first = await linkHeadset('leaver');
		const second = await linkHeadset('leaver');
		const [{ id }] = await headsets.list('leaver');

		await headsets.unlink('meddler', id);
		expect(await headsets.list('leaver')).toHaveLength(2);
		await headsets.unlink('leaver', id);
		await expect(headsets.ownerOf(first)).rejects.toMatchObject({ status: 401 });
		await headsets.unlinkToken(second);
		await expect(headsets.ownerOf(second)).rejects.toMatchObject({ status: 401 });
	});

	it('stops for suspended accounts and at the limit', async () => {
		await createUser('collector');
		const token = await linkHeadset('collector');
		for (let count = 1; count < headsetLimits.headsets; count += 1) await linkHeadset('collector');
		await expect(linkHeadset('collector')).rejects.toMatchObject({ status: 409 });

		await surreal.query(surql`UPDATE ${userRecord('collector')} SET suspended = true`);
		await expect(headsets.ownerOf(token)).rejects.toMatchObject({ status: 403 });
	});
});

describe('a level on headsets', () => {
	it('is missing, up to date or outdated on each, and forgotten with the headset', async () => {
		const owner = await createUser('syncer');
		await createUser('nosy');
		const [first] = [await linkHeadset(owner.id), await linkHeadset(owner.id)];
		const levelId = newProgressId();
		const save = (basedOn: number) =>
			levels.save(owner, levelId, {
				content: createLevelUpload({ noteCount: 10 + basedOn }),
				cover: undefined,
				publishedId: '',
				basedOn
			});
		const statesFor = async (userId: string) => {
			const { level, headsets: synced } = await headsets.syncOf(userId, levelId);
			return [level, ...synced.map(({ state }) => state)];
		};

		expect(await statesFor(owner.id)).toEqual(['missing', 'missing', 'missing']);
		await save(0);
		expect(await statesFor(owner.id)).toEqual(['withoutSong', 'missing', 'missing']);
		await levels.keepSong(owner, levelId, withoutSongTags(makeSong('Synced')) as Uint8Array);
		await headsets.noteCopy(first, levelId, 1);
		expect(await statesFor(owner.id)).toEqual(['ready', 'current', 'missing']);
		await save(1);
		expect(await statesFor(owner.id)).toEqual(['ready', 'outdated', 'missing']);
		await headsets.noteCopy(first, levelId, 2);
		expect(await statesFor(owner.id)).toEqual(['ready', 'current', 'missing']);
		expect(await statesFor('nosy')).toEqual(['missing']);

		await headsets.unlinkToken(first);
		expect(await surreal.query(surql`SELECT * FROM headsetCopy`)).toEqual([[]]);
	});

	it('counts as fetched before this was kept if the headset was seen after the last change', async () => {
		const owner = await createUser('early');
		await linkHeadset(owner.id);
		const [older, newer] = [newProgressId(), newProgressId()];
		for (const id of [older, newer]) {
			await levels.save(owner, id, {
				content: createLevelUpload(),
				cover: undefined,
				publishedId: '',
				basedOn: 0
			});
			await levels.keepSong(owner, id, withoutSongTags(makeSong('Early')) as Uint8Array);
		}
		await surreal.query(
			surql`UPDATE ${new RecordId('levelInProgress', older)} SET updatedAt = time::now() - 1d;
				UPDATE ${new RecordId('levelInProgress', newer)} SET updatedAt = time::now() + 1d`
		);
		const { statements } = migrations.find(({ name }) => name === '0044_headset_copies')!;
		await surreal.query(statements.slice(statements.indexOf('FOR $headset')));

		expect((await headsets.syncOf(owner.id, older)).headsets[0].state).toBe('current');
		expect((await headsets.syncOf(owner.id, newer)).headsets[0].state).toBe('missing');
	});
});

describe('songs for headsets', () => {
	it('come back as they were uploaded, to their owner alone', async () => {
		await createUser('singer');
		await createUser('listener');
		const song = makeSong('Morning');
		const id = await songs.add('singer', '../Some/Artist - Morning.ogg', song);

		expect(await songs.list('singer')).toEqual([
			{
				id,
				name: 'Some Artist - Morning',
				extension: '.ogg',
				bytes: song.length,
				sha256: hashContent(song)
			}
		]);
		const { content } = await songs.file('singer', id);
		expect(hashContent(content as Uint8Array)).toBe(hashContent(song));
		expect(await songs.add('singer', 'Again.ogg', song)).toBe(id);
		expect(await songs.list('listener')).toEqual([]);
		await expect(songs.file('listener', id)).rejects.toMatchObject({ status: 404 });
		await expect(songs.remove('listener', id)).rejects.toMatchObject({ status: 404 });
	});

	it('are refused when they are no song or blocked', async () => {
		await createUser('uploader');
		const noSong = songs.add('uploader', 'notes.txt', new Uint8Array([1, 2, 3]));
		await expect(noSong).rejects.toMatchObject({ status: 422 });

		const song = makeSong('Blocked');
		const id = await songs.add('uploader', 'Blocked.ogg', song);
		isBlocked = true;
		await expect(songs.file('uploader', id)).rejects.toMatchObject({ status: 451 });
		const other = songs.add('uploader', 'Other.ogg', makeSong('Also blocked'));
		await expect(other).rejects.toMatchObject({ status: 451 });
		isBlocked = false;
	});

	it('keep a file that a level in progress or another account still needs', async () => {
		const mapper = await createUser('mapper');
		await createUser('friend');
		const song = withoutSongTags(makeSong('Shared')) as Uint8Array;
		const hash = hashContent(song);
		const levelId = newProgressId();
		const content = createLevelUpload({ songName: 'Shared' });
		await levels.save(mapper, levelId, {
			content,
			cover: undefined,
			publishedId: '',
			basedOn: 0
		});
		await levels.keepSong(mapper, levelId, song);
		await songs.add('mapper', 'Shared.ogg', song);
		await songs.add('friend', 'Shared.ogg', song);

		await levels.remove(mapper, levelId);
		expect(await storage.get(hash)).toBeDefined();
		await songs.removeAllOf('mapper');
		expect(await storage.get(hash)).toBeDefined();
		await songs.removeAllOf('friend');
		expect(await storage.get(hash)).toBeUndefined();
	});
});
