import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zipSync } from 'fflate';
import { RecordId, surql, type Surreal } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readLevel } from '#lib/level/index.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { HeadsetLevels } from '#lib/server/headsets/headsetLevels.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { LevelsInProgress } from '#lib/server/levels/levelsInProgress.ts';
import { ProgressSongs } from '#lib/server/levels/progressSongs.ts';
import { AccountSongFiles } from '#lib/server/songs/accountSongFiles.ts';
import { createFileStorage } from '#lib/server/storage/blobStorage.ts';
import { newProgressId, progressLimits } from '#lib/shared/levelsInProgress.ts';
import { createLevelUpload, levelFiles, type FixtureOptions } from '../support/levelFixture';
import { createTestDatabase } from '../support/testDatabase';

let surreal: Surreal;
let remove: () => Promise<void>;
let directory: string;
let isBlocked = false;
let levels: LevelsInProgress;
let headsetLevels: HeadsetLevels;

async function createOwner(id: string) {
	const user = { name: id, email: `${id}@example.org`, role: 'user', emailVerified: true };
	const stored = { ...user, createdAt: new Date(), updatedAt: new Date() };
	await surreal.query(surql`CREATE ${userRecord(id)} CONTENT ${stored}`);
	return { id, name: id };
}

function upload(options: FixtureOptions = {}): Uint8Array {
	return createLevelUpload({ songName: 'Headset Level', ...options });
}

beforeAll(async () => {
	({ surreal, remove } = await createTestDatabase());
	await runMigrations(surreal);
	directory = await mkdtemp(join(tmpdir(), 'autochart-headset-levels-'));
	const files = new AccountSongFiles(surreal, createFileStorage(directory));
	levels = new LevelsInProgress(
		surreal,
		new ProgressSongs(surreal, files, () => Promise.resolve(false))
	);
	headsetLevels = new HeadsetLevels(levels, () => Promise.resolve(isBlocked));
});

afterAll(async () => {
	await remove();
	await rm(directory, { recursive: true, force: true });
});

describe('levels of headsets', () => {
	it('become levels in progress and come back with their song, to their owner alone', async () => {
		const owner = await createOwner('maker');
		const stranger = await createOwner('stranger');
		const id = newProgressId();

		expect(await headsetLevels.save(owner, id, 0, upload())).toBe(1);

		const [listed] = await levels.list(owner.id);
		expect(listed).toMatchObject({ id, revision: 1, songName: 'Headset Level', hasSong: true });
		expect(listed.coverAddress).not.toBe('');
		expect(await headsetLevels.list(owner.id)).toEqual([
			{
				id,
				revision: 1,
				songName: 'Headset Level',
				songAuthorName: 'Fixture Artist',
				hasSong: true
			}
		]);
		const { archive, revision } = await headsetLevels.archive(owner, id);
		const level = await readLevel(archive);
		expect(revision).toBe(1);
		expect(level.files.has(level.info.songFileName)).toBe(true);
		expect(await headsetLevels.list(stranger.id)).toEqual([]);
		await expect(headsetLevels.archive(stranger, id)).rejects.toMatchObject({ status: 404 });
		const foreign = headsetLevels.save(stranger, id, 0, upload());
		await expect(foreign).rejects.toMatchObject({ status: 409 });
	});

	it('take a change based on the latest revision only', async () => {
		const owner = await createOwner('changer');
		const id = newProgressId();
		await headsetLevels.save(owner, id, 0, upload());

		expect(await headsetLevels.save(owner, id, 1, upload({ noteCount: 20 }))).toBe(2);

		const outdated = headsetLevels.save(owner, id, 1, upload({ noteCount: 10 }));
		await expect(outdated).rejects.toMatchObject({ status: 409 });
		const otherSong = headsetLevels.save(owner, id, 1, upload({ noteCount: 20, songName: 'Else' }));
		await expect(otherSong).rejects.toMatchObject({ status: 409 });
		expect((await headsetLevels.list(owner.id))[0].revision).toBe(2);
	});

	it('answer a repeated upload with the revision it got', async () => {
		const owner = await createOwner('repeater');
		const id = newProgressId();
		await headsetLevels.save(owner, id, 0, upload());

		expect(await headsetLevels.save(owner, id, 0, upload())).toBe(1);
		expect(await headsetLevels.list(owner.id)).toHaveLength(1);
	});

	it('are removed as a part of another one only if nothing is lost', async () => {
		const owner = await createOwner('merger');
		const [part, whole, other, published] = Array.from({ length: 4 }, newProgressId);
		await headsetLevels.save(owner, part, 0, upload());
		await headsetLevels.save(owner, whole, 0, upload());
		await headsetLevels.save(owner, other, 0, upload({ difficulty: 'Hard' }));
		await headsetLevels.save(owner, published, 0, upload());
		await surreal.query(
			surql`UPDATE ${new RecordId('levelInProgress', published)} SET publishedId = 'abc'`
		);
		const removal = (id: string, revision: number, into: string) =>
			headsetLevels.removeMerged(owner, id, revision, into);

		await expect(removal(part, 1, other)).rejects.toMatchObject({ status: 409 });
		await expect(removal(part, 1, part)).rejects.toMatchObject({ status: 409 });
		await expect(removal(part, 2, whole)).rejects.toMatchObject({ status: 409 });
		await expect(removal(published, 1, whole)).rejects.toMatchObject({ status: 409 });
		expect(await headsetLevels.list(owner.id)).toHaveLength(4);

		await removal(part, 1, whole);
		await removal(part, 1, whole);

		const left = (await headsetLevels.list(owner.id)).map(({ id }) => id);
		expect(left.toSorted()).toEqual([whole, other, published].toSorted());
	});

	it('are refused without a song, when blocked or when they are no level', async () => {
		const owner = await createOwner('refused');
		const withoutSong = zipSync(levelFiles());
		const save = (archive: Uint8Array) => headsetLevels.save(owner, newProgressId(), 0, archive);

		await expect(save(withoutSong)).rejects.toMatchObject({ status: 422 });
		await expect(save(new Uint8Array([1, 2, 3]))).rejects.toMatchObject({ status: 422 });
		isBlocked = true;
		await expect(save(upload())).rejects.toMatchObject({ status: 451 });
		isBlocked = false;
		expect(await headsetLevels.list(owner.id)).toEqual([]);
	});

	it('leave nothing behind when the account is full', async () => {
		const owner = await createOwner('full');
		const id = newProgressId();
		await headsetLevels.save(owner, id, 0, upload());
		await surreal.query(
			surql`UPDATE levelInProgress SET songBytes = ${progressLimits.songBytesPerUser}
				WHERE owner = ${userRecord(owner.id)}`
		);

		const refused = headsetLevels.save(owner, newProgressId(), 0, upload({ noteCount: 8 }));

		await expect(refused).rejects.toMatchObject({ status: 507 });
		expect(await headsetLevels.list(owner.id)).toHaveLength(1);
	});
});
