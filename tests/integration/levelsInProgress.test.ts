import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zipSync } from 'fflate';
import { surql, type Surreal } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readLevel } from '#lib/level/index.ts';
import { withoutSongTags } from '#lib/level/oggTags.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { LevelsInProgress, readProgressUpload } from '#lib/server/levels/levelsInProgress.ts';
import { ProgressSongs } from '#lib/server/levels/progressSongs.ts';
import { AccountSongFiles } from '#lib/server/songs/accountSongFiles.ts';
import {
	createFileStorage,
	hashContent,
	type BlobStorage
} from '#lib/server/storage/blobStorage.ts';
import { newProgressId, progressLimits } from '#lib/shared/levelsInProgress.ts';
import { createLevelUpload, levelFiles, pngOf } from '../support/levelFixture';
import { makeSong } from '../support/songs';
import { createTestDatabase } from '../support/testDatabase';

const smallCover = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

let surreal: Surreal;
let remove: () => Promise<void>;
let directory: string;
let storage: BlobStorage;
let blockedHash = '';
let levels: LevelsInProgress;
let owner: SessionUser;
let stranger: SessionUser;

async function createUser(id: string): Promise<SessionUser> {
	const user = { name: id, email: `${id}@example.org`, role: 'user', emailVerified: true };
	const stored = { ...user, createdAt: new Date(), updatedAt: new Date() };
	await surreal.query(surql`CREATE ${userRecord(id)} CONTENT ${stored}`);
	return { ...user, id, suspended: false };
}

function upload(songName: string, basedOn = 0) {
	return {
		content: createLevelUpload({ songName }),
		cover: smallCover,
		publishedId: '',
		basedOn
	};
}

/** As it is kept: without tags. */
function storedSong(name: string): { song: Uint8Array; hash: string } {
	const song = withoutSongTags(makeSong(name)) as Uint8Array;
	return { song, hash: hashContent(song) };
}

beforeAll(async () => {
	({ surreal, remove } = await createTestDatabase());
	await runMigrations(surreal);
	directory = await mkdtemp(join(tmpdir(), 'autochart-progress-'));
	storage = createFileStorage(directory);
	const songs = new ProgressSongs(surreal, new AccountSongFiles(surreal, storage), (hash) =>
		Promise.resolve(hash === blockedHash)
	);
	levels = new LevelsInProgress(surreal, songs);
	owner = await createUser('owner');
	stranger = await createUser('stranger');
});

afterAll(async () => {
	await remove();
	await rm(directory, { recursive: true, force: true });
});

describe('levels in progress', () => {
	const id = newProgressId();

	it('keeps the charts apart from the song', async () => {
		expect(await levels.save(owner, id, upload('Night Drive'))).toBe(1);

		const { content, revision, publishedId } = await levels.content(owner, id);
		const level = await readLevel(content);
		expect({ revision, publishedId }).toEqual({ revision: 1, publishedId: '' });
		expect(level.difficulties[0].beatmap.notes).toHaveLength(40);
		expect([...level.files.keys()]).toEqual(['cover.png']);
	});

	it('lists what is needed to choose one', async () => {
		const [listed] = await levels.list(owner.id);

		expect(listed).toMatchObject({
			id,
			songName: 'Night Drive',
			difficulties: [{ characteristic: 'Standard', name: 'Expert', notes: 40 }],
			coverAddress: `/api/levels-in-progress/${id}/cover?revision=1`,
			revision: 1,
			hasSong: false
		});
		expect(Math.abs(Date.now() - listed.editedAt)).toBeLessThan(60_000);
		expect(await levels.cover(owner, id)).toEqual(smallCover);
	});

	it('takes changes only to the newest revision', async () => {
		expect(await levels.save(owner, id, upload('Night Drive 2', 1))).toBe(2);

		const outdated = levels.save(owner, id, upload('Night Drive 3', 1));
		await expect(outdated).rejects.toMatchObject({ status: 409 });
		const again = levels.save(owner, id, upload('Night Drive 3'));
		await expect(again).rejects.toMatchObject({ status: 409 });
		expect((await levels.list(owner.id))[0].songName).toBe('Night Drive 2');
	});

	it('is nobody else’s business', async () => {
		expect(await levels.list(stranger.id)).toEqual([]);
		await expect(levels.content(stranger, id)).rejects.toMatchObject({ status: 404 });
		expect(await levels.cover(stranger, id)).toBeUndefined();
		await expect(levels.save(stranger, id, upload('Mine', 2))).rejects.toMatchObject({
			status: 409
		});
		await levels.remove(stranger, id);
		expect(await levels.list(owner.id)).toHaveLength(1);
	});

	it('refuses what is no level', async () => {
		const broken = { ...upload('Broken'), content: new Uint8Array([1, 2, 3]) };
		await expect(levels.save(owner, newProgressId(), broken)).rejects.toMatchObject({
			status: 422
		});
		await expect(levels.save(owner, 'level:other', upload('Odd'))).rejects.toMatchObject({
			status: 404
		});

		const form = new FormData();
		form.set('content', new Blob(['zip']));
		form.set('cover', new Blob(['<svg>']));
		await expect(readProgressUpload(form)).rejects.toMatchObject({ status: 422 });
	});

	it('keeps the song for its owner alone', async () => {
		const { song, hash } = storedSong('Night Drive');
		await levels.keepSong(owner, id, song);

		expect((await levels.list(owner.id))[0].hasSong).toBe(true);
		expect(hashContent((await levels.song(owner, id)) as Uint8Array)).toBe(hash);
		await expect(levels.song(stranger, id)).rejects.toMatchObject({ status: 404 });
		await expect(levels.keepSong(stranger, id, song)).rejects.toMatchObject({ status: 404 });
		const noSong = levels.keepSong(owner, id, new Uint8Array([1, 2, 3]));
		await expect(noSong).rejects.toMatchObject({ status: 422 });

		await levels.save(owner, id, upload('Night Drive 4', 2));
		expect((await levels.list(owner.id))[0].hasSong).toBe(true);
	});

	it('neither takes nor gives back a blocked song', async () => {
		const { song, hash } = storedSong('Night Drive');
		blockedHash = hash;
		await expect(levels.keepSong(owner, id, song)).rejects.toMatchObject({ status: 451 });
		await expect(levels.song(owner, id)).rejects.toMatchObject({ status: 451 });

		blockedHash = '';
		expect(await levels.song(owner, id)).toBeDefined();
	});

	it('deletes a song with the last level that has it', async () => {
		const [second, third] = [newProgressId(), newProgressId()];
		const shared = storedSong('Night Drive');
		const replacing = storedSong('Second');
		await levels.save(owner, second, upload('Second'));
		await levels.keepSong(owner, second, shared.song);
		await levels.save(stranger, third, upload('Third'));
		await levels.keepSong(stranger, third, replacing.song);

		await levels.remove(owner, id);
		expect((await levels.list(owner.id)).map((level) => level.id)).toEqual([second]);
		expect(await storage.get(shared.hash)).toBeDefined();
		await levels.keepSong(owner, second, replacing.song);
		expect(await storage.get(shared.hash)).toBeUndefined();

		await levels.removeAllOf(owner.id);
		expect(await levels.list(owner.id)).toEqual([]);
		expect(await storage.get(replacing.hash)).toBeDefined();
		await levels.remove(stranger, third);
		expect(await storage.get(replacing.hash)).toBeUndefined();
	});

	it('have room for a large light show, but not for any number of them', async () => {
		const packedPixels = randomBytes(progressLimits.contentBytes - 100_000);
		const cover = pngOf(packedPixels);
		const content = zipSync({ ...levelFiles(), 'cover.png': cover }, { level: 0 });
		const large = newProgressId();
		const small = newProgressId();

		await levels.save(owner, large, { ...upload('Large'), content });
		const kept = await readLevel((await levels.content(owner, large)).content);
		expect(hashContent(kept.files.get('cover.png') as Uint8Array)).toBe(hashContent(cover));

		await surreal.query(surql`UPDATE levelInProgress
			SET contentBytes = ${progressLimits.contentBytesPerUser} WHERE owner = ${userRecord(owner.id)}`);
		await expect(levels.save(owner, small, upload('One more'))).rejects.toMatchObject({
			status: 507
		});
		await levels.save(owner, large, upload('Smaller again', 1));
		await levels.save(owner, small, upload('One more'));
		await levels.removeAllOf(owner.id);
	});

	it('has room for a limited number', async () => {
		const content = upload('One of many');
		for (let count = 0; count < progressLimits.levelsPerUser; count += 1) {
			await levels.save(stranger, newProgressId(), content);
		}
		await expect(levels.save(stranger, newProgressId(), content)).rejects.toMatchObject({
			status: 507
		});
	});
});
