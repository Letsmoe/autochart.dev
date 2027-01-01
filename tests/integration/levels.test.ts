import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { surql, type Surreal } from 'surrealdb';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readLevel, recordGenerated, writeLevel } from '#lib/level/index.ts';
import { readActivity } from '#lib/server/admin/activity.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { canView } from '#lib/server/levels/access.ts';
import type { LevelDetails } from '#lib/server/levels/levelInput.ts';
import { findLevel, levelRecord, userRecord } from '#lib/server/levels/levelRecords.ts';
import { LevelService } from '#lib/server/levels/levelService.ts';
import { levelsPublishing } from '#lib/server/levels/publishedFiles.ts';
import { RatingService } from '#lib/server/levels/ratings.ts';
import { parseSearchFilters, searchLevels } from '#lib/server/levels/search.ts';
import { setLevelModeration } from '#lib/server/moderation/moderation.ts';
import { listOpenReports } from '#lib/server/moderation/reportQueue.ts';
import { createReport } from '#lib/server/moderation/reports.ts';
import { createFileStorage } from '#lib/server/storage/blobStorage.ts';
import { Staydown } from '#lib/server/takedowns/staydown.ts';
import { levelLimits } from '#lib/shared/catalogue.ts';
import {
	createLevelUpload,
	levelFiles,
	ownSong,
	songStart,
	tinyPng
} from '../support/levelFixture';
import { makeSong } from '../support/songs';
import { createTestDatabase } from '../support/testDatabase';

let surreal: Surreal;
let remove: () => Promise<void>;
let directory: string;
let levels: LevelService;
let owner: SessionUser;
let stranger: SessionUser;
let admin: SessionUser;

async function createUser(id: string, name: string, role = 'user'): Promise<SessionUser> {
	const user = { name, email: `${id}@example.org`, role, emailVerified: true };
	const stored = { ...user, createdAt: new Date(), updatedAt: new Date() };
	await surreal.query(surql`CREATE ${userRecord(id)} CONTENT ${stored}`);
	return { ...user, id, suspended: false };
}

function details(changes: Partial<LevelDetails> = {}): LevelDetails {
	const plain = { title: 'Neon Rush', description: '', tags: ['rock'], ...ownSong };
	return { ...plain, visibility: 'public', ...changes };
}

async function search(query: string) {
	const found = await searchLevels(surreal, parseSearchFilters(new URLSearchParams(query)));
	return found.levels.map((level) => level.title);
}

async function storedFiles(): Promise<number> {
	const entries = await readdir(directory, { recursive: true, withFileTypes: true });
	return entries.filter((entry) => entry.isFile()).length;
}

beforeAll(async () => {
	({ surreal, remove } = await createTestDatabase());
	await runMigrations(surreal);
	directory = await mkdtemp(join(tmpdir(), 'autochart-levels-'));
	const staydown = new Staydown(surreal, () => new Date());
	levels = new LevelService(surreal, createFileStorage(directory), staydown);
	owner = await createUser('owner', 'Owner');
	stranger = await createUser('stranger', 'Stranger');
	admin = await createUser('admin', 'Admin', 'admin');
});

afterAll(async () => {
	await remove();
	await rm(directory, { recursive: true, force: true });
});

async function published(hash: string): Promise<boolean> {
	const ids = await levelsPublishing(surreal, hash);
	return ids.length > 0;
}

describe('levels', () => {
	let id: string;

	it('publishes a level with what its archive says', async () => {
		id = await levels.publish(owner, details(), createLevelUpload({ songName: 'Night Drive' }));
		const level = await findLevel(surreal, id);

		expect(level?.songName).toBe('Night Drive');
		expect(level?.durationSeconds).toBeCloseTo(30);
		expect(level?.difficulties[0]).toMatchObject({ name: 'Expert', notes: 40 });
	});

	it('names the owner as the mapper where the file names the generator', async () => {
		const draft = details({ visibility: 'draft' });
		const mapperOf = async (levelId: string) => {
			const level = await findLevel(surreal, levelId);
			const file = await createFileStorage(directory).get(level?.archiveHash || '');
			const { info } = await readLevel(new Uint8Array(file || []));
			expect(level?.levelAuthorName).toBe(info.levelAuthorName);
			return info.levelAuthorName;
		};
		const generated = createLevelUpload({ levelAuthorName: 'AutoChart' });
		const named = await levels.publish(owner, draft, generated);
		expect(await mapperOf(named)).toBe('Owner');

		await levels.replace(owner, named, draft, createLevelUpload({ levelAuthorName: 'Somebody' }));
		expect(await mapperOf(named)).toBe('Somebody');
		await levels.replace(owner, named, draft, generated);
		expect(await mapperOf(named)).toBe('Owner');
		await levels.delete(owner, named);
	});

	it('works out by itself whether a level gets the label for generated ones', async () => {
		const upload = async (removedNotes: number) => {
			const written = await readLevel(createLevelUpload({ songName: 'Machine Made' }));
			const generated = recordGenerated(written);
			const [difficulty] = generated.difficulties;
			const { beatmap } = difficulty;
			const notes = beatmap.notes.slice(removedNotes);
			const changed = { ...difficulty, beatmap: { ...beatmap, notes } };
			return writeLevel({ ...generated, difficulties: [changed] });
		};
		const machineMade = await levels.publish(
			owner,
			details({ visibility: 'draft' }),
			await upload(3)
		);
		expect((await findLevel(surreal, id))?.aiGenerated).toBe(false);
		expect((await findLevel(surreal, machineMade))?.aiGenerated).toBe(true);

		await levels.replace(owner, machineMade, details({ visibility: 'draft' }), await upload(4));
		expect((await findLevel(surreal, machineMade))?.aiGenerated).toBe(false);
		await levels.delete(owner, machineMade);
	});

	it('recommends what people made before what was generated, but good ratings still count', async () => {
		const generated = recordGenerated(await readLevel(createLevelUpload()));
		const machineMade = await levels.publish(
			owner,
			details({ title: 'Machine Made' }),
			await writeLevel(generated)
		);
		expect(await search('sort=new')).toEqual(['Machine Made', 'Neon Rush']);
		expect(await search('')).toEqual(['Neon Rush', 'Machine Made']);
		expect(await search('handmade=1&sort=new')).toEqual(['Neon Rush']);
		expect(await search('handmade=1&q=neon&tags=rock&page=3')).toEqual(['Neon Rush']);
		expect(await search('handmade=1&q=machine')).toEqual([]);

		await surreal.query(surql`UPDATE ${levelRecord(machineMade)} SET score = 0.7`);
		expect(await search('')).toEqual(['Machine Made', 'Neon Rush']);
		await levels.delete(owner, machineMade);
	});

	it('refuses a file that is not a level with a message', async () => {
		const attempt = levels.publish(owner, details(), new Uint8Array([1, 2, 3]));

		await expect(attempt).rejects.toMatchObject({ status: 422 });
	});

	it('finds it by words, difficulty, speed, tag and stage', async () => {
		expect(await search('q=nigh')).toEqual(['Neon Rush']);
		expect(await search('q=fixture+artist')).toEqual(['Neon Rush']);
		expect(await search('q=absent')).toEqual([]);
		expect(await search('q=owner')).toEqual(['Neon Rush']);
		expect(await search('q=neon+OWN')).toEqual(['Neon Rush']);
		expect(await search('q=stranger')).toEqual([]);
		expect(await search('q=neon&page=7')).toEqual(['Neon Rush']);
		expect(await search('difficulty=Expert&minimumSpeed=1&tags=rock')).toEqual(['Neon Rush']);
		expect(await search('difficulty=Easy')).toEqual([]);
		expect(await search('maximumSpeed=0.5')).toEqual([]);
		expect(await search('stage=DefaultEnvironment&sort=popular')).toEqual(['Neon Rush']);
	});

	it('keeps drafts to their owner', async () => {
		await levels.changeDetails(owner, id, details({ visibility: 'draft' }));
		const level = await findLevel(surreal, id);
		if (!level) throw new Error('The level is gone');

		expect(canView(level, owner)).toBe(true);
		expect(canView(level, stranger)).toBe(false);
		expect(canView(level, undefined)).toBe(false);
		expect(await published(level.archiveHash)).toBe(false);
		expect(await search('')).toEqual([]);
		await levels.changeDetails(owner, id, details());
	});

	it('lets nobody else change or delete it', async () => {
		const upload = createLevelUpload();

		await expect(levels.replace(stranger, id, details(), upload)).rejects.toMatchObject({
			status: 404
		});
		await expect(levels.delete(stranger, id)).rejects.toMatchObject({ status: 404 });
	});

	it('adds a version when replaced', async () => {
		const upload = createLevelUpload({ noteCount: 80 });
		await levels.replace(owner, id, details(), upload);
		const level = await findLevel(surreal, id);

		expect(level?.versionNumber).toBe(2);
		expect(level?.difficulties[0].notes).toBe(80);
	});

	it('numbers replacements that arrive at the same time one after the other', async () => {
		const draft = details({ visibility: 'draft' });
		const other = await levels.publish(owner, draft, createLevelUpload());
		const replaceWith = (noteCount: number) =>
			levels.replace(owner, other, draft, createLevelUpload({ noteCount }));

		await Promise.all([replaceWith(50), replaceWith(60)]);
		expect((await findLevel(surreal, other))?.versionNumber).toBe(3);
		await levels.delete(owner, other);
	});

	it('counts one rating per player', async () => {
		const ratings = new RatingService(surreal);
		const level = await findLevel(surreal, id);
		if (!level) throw new Error('The level is gone');

		await ratings.rate(stranger, level, 1);
		await ratings.rate(stranger, level, -1);
		expect(await findLevel(surreal, id)).toMatchObject({ upCount: 0, downCount: 1 });
		await ratings.rate(stranger, level, 0);
		expect(await findLevel(surreal, id)).toMatchObject({ upCount: 0, downCount: 0 });
		await expect(ratings.rate(owner, level, 1)).rejects.toMatchObject({ status: 403 });
	});

	it('hides, restores and logs on a moderator decision', async () => {
		const level = await findLevel(surreal, id);
		if (!level) throw new Error('The level is gone');
		const report = { reason: 'spam' as const, details: '', contactAddress: undefined };
		await createReport(surreal, level, report, stranger.id);
		expect(await listOpenReports(surreal)).toHaveLength(1);

		await setLevelModeration(surreal, { admin, targetId: id, note: 'spam' }, 'hidden');

		expect(await listOpenReports(surreal)).toEqual([]);
		expect(await search('')).toEqual([]);
		expect(await published(level.archiveHash)).toBe(false);
		await setLevelModeration(surreal, { admin, targetId: id, note: '' }, 'visible');
		expect(await search('')).toEqual(['Neon Rush']);
		expect((await readActivity(surreal, 10)).map((entry) => entry.action)).toEqual([
			'restore level',
			'hide level'
		]);
	});

	it('removes files nothing refers to when a level goes with its account', async () => {
		expect(await storedFiles()).toBeGreaterThan(0);

		await levels.removeUserContent(owner.id);

		expect(await findLevel(surreal, id)).toBeUndefined();
		expect(await storedFiles()).toBe(0);
	});
});

describe('files that cannot be deleted at the moment', () => {
	let reachable: boolean;
	let unreliable: LevelService;

	beforeEach(() => {
		reachable = true;
		const storage = createFileStorage(directory);
		const remove = (hash: string) => {
			if (!reachable) return Promise.reject(new Error('The storage is out of reach'));
			return storage.remove(hash);
		};
		const staydown = new Staydown(surreal, () => new Date());
		unreliable = new LevelService(surreal, { ...storage, remove }, staydown);
	});

	it.each([
		['purged', (id: string) => unreliable.purgeFiles(id)],
		['deleted', (id: string) => unreliable.delete(owner, id)]
	])('are gone once a level is %s again', async (_, removeLevel) => {
		const filesBefore = await storedFiles();
		const id = await unreliable.publish(owner, details(), createLevelUpload());
		reachable = false;
		await expect(removeLevel(id)).rejects.toThrow('out of reach');
		expect(await findLevel(surreal, id)).toBeDefined();
		expect(await storedFiles()).toBeGreaterThan(filesBefore);

		reachable = true;
		await removeLevel(id);
		expect(await storedFiles()).toBe(filesBefore);
	});

	it('do not get in the way of a new version, and go with the level', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		const filesBefore = await storedFiles();
		const id = await unreliable.publish(owner, details(), createLevelUpload());
		reachable = false;
		for (let version = 1; version <= levelLimits.versionsKept; version += 1) {
			const upload = createLevelUpload({ noteCount: 40 + version });
			await unreliable.replace(owner, id, details(), upload);
		}
		expect(logged).toHaveBeenCalledOnce();
		logged.mockRestore();

		reachable = true;
		await unreliable.delete(owner, id);
		expect(await storedFiles()).toBe(filesBefore);
	});

	it('stay while another level uses them', async () => {
		const upload = createLevelUpload();
		const first = await unreliable.publish(owner, details(), upload);
		const second = await unreliable.publish(owner, details(), upload);
		await unreliable.delete(owner, first);
		const level = await findLevel(surreal, second);

		expect(await createFileStorage(directory).get(level?.archiveHash || '')).toBeDefined();
		await unreliable.delete(owner, second);
	});
});

describe('what an upload may hold', () => {
	function publishWith(name: string, content: Uint8Array) {
		const files = { ...levelFiles(), 'song.egg': makeSong('Fixture Song') };
		return levels.publish(owner, details(), zipSync({ ...files, [name]: content }));
	}

	it('refuses a missing, broken or short song', async () => {
		const missing = levels.publish(owner, details(), zipSync(levelFiles()));
		await expect(missing).rejects.toMatchObject({
			status: 422,
			message: expect.stringContaining('without its song') as string
		});
		for (const song of [songStart, strToU8('no song'), makeSong('Short', 5)]) {
			await expect(publishWith('song.egg', song)).rejects.toMatchObject({ status: 422 });
		}
	});

	it('refuses a broken cover and other files', async () => {
		const brokenCover = tinyPng().slice(0, 40);
		await expect(publishWith('cover.png', brokenCover)).rejects.toMatchObject({ status: 422 });
		await expect(publishWith('notes.txt', strToU8('hello'))).rejects.toMatchObject({ status: 422 });
	});

	it('is written anew, with a small picture of the cover beside it', async () => {
		const id = await levels.publish(owner, details(), createLevelUpload());
		const level = await findLevel(surreal, id);
		const storage = createFileStorage(directory);
		const stored = await storage.get(level?.archiveHash || '');
		const cover = await storage.get(level?.coverHash || '');

		expect(Object.keys(unzipSync(new Uint8Array(stored || []))).sort()).toEqual([
			'ExpertStandard.dat',
			'Info.dat',
			'cover.png',
			'song.egg'
		]);
		expect([...(cover || [])].slice(0, 2)).toEqual([0xff, 0xd8]);
	});
});
