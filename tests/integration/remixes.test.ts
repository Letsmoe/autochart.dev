import { surql } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readLevel, recordGenerated, writeLevel, type Level } from '#lib/level/index.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import type { LevelDetails } from '#lib/server/levels/levelInput.ts';
import { levelRecord } from '#lib/server/levels/levelRecords.ts';
import { LevelService } from '#lib/server/levels/levelService.ts';
import { LevelsInProgress } from '#lib/server/levels/levelsInProgress.ts';
import { ProgressSongs } from '#lib/server/levels/progressSongs.ts';
import { Remixes, remixLinks } from '#lib/server/levels/remixes.ts';
import { remixSourceFinder } from '#lib/server/levels/remixSources.ts';
import { AccountSongFiles } from '#lib/server/songs/accountSongFiles.ts';
import { Staydown } from '#lib/server/takedowns/staydown.ts';
import { createLevelUpload, ownSong } from '../support/levelFixture';
import { createTakedownWorld, type TakedownWorld } from '../support/takedownWorld';

let world: TakedownWorld;
let levels: LevelService;
let progress: LevelsInProgress;
let remixes: Remixes;
let owner: SessionUser;
let remixer: SessionUser;

function details(title: string, changes: Partial<LevelDetails> = {}): LevelDetails {
	const plain = { title, description: '', tags: [], ...ownSong };
	return { ...plain, visibility: 'public', remixAllowed: true, ...changes };
}

async function publishOriginal(title: string, changes: Partial<LevelDetails> = {}) {
	const upload = createLevelUpload({ songName: title });
	return levels.publish(owner, details(title, changes), upload);
}

async function publishGenerated(title: string) {
	const generated = recordGenerated(await readLevel(createLevelUpload({ songName: title })));
	return levels.publish(owner, details(title), await writeLevel(generated));
}

/** The copy as the editor has it: the charts of the level in progress together with its song. */
async function copyOf(progressId: string): Promise<Level> {
	const { content } = await progress.content(remixer, progressId);
	const level = await readLevel(content);
	const song = await progress.song(remixer, progressId);
	level.files.set(level.info.songFileName, new Uint8Array(song || []));
	return level;
}

function withoutNotes(level: Level, count: number): Level {
	const difficulties = level.difficulties.map((difficulty) => {
		const notes = difficulty.beatmap.notes.slice(count);
		return { ...difficulty, beatmap: { ...difficulty.beatmap, notes } };
	});
	return { ...level, difficulties };
}

/** The fixtures of all songs have the same notes; this makes a chart of its own. */
function movedByHalfABeat(level: Level): Level {
	const difficulties = level.difficulties.map((difficulty) => {
		const notes = difficulty.beatmap.notes.map((note) => ({ ...note, beat: note.beat + 0.5 }));
		return { ...difficulty, beatmap: { ...difficulty.beatmap, notes } };
	});
	return { ...level, difficulties };
}

/** Like a browser that drops what tells generated notes from others. */
function withoutRecords(level: Level): Level {
	const difficulties = level.difficulties.map((difficulty) => {
		return { ...difficulty, beatmap: { ...difficulty.beatmap, unknown: {} } };
	});
	return { ...level, difficulties };
}

async function publishCopy(level: Level, progressId = '', title = 'A Remix') {
	const upload = await writeLevel(level);
	return levels.publish(remixer, details(title), upload, undefined, progressId);
}

async function linksOf(id: string) {
	const level = await world.level(id);
	if (!level) throw new Error('The level is gone');
	return remixLinks(world.surreal, level);
}

async function isLabelled(id: string) {
	return (await world.level(id))?.aiGenerated;
}

beforeAll(async () => {
	world = await createTakedownWorld();
	const files = new AccountSongFiles(world.surreal, world.storage);
	const songs = new ProgressSongs(world.surreal, files, (hash) => world.levels.isSongRefused(hash));
	progress = new LevelsInProgress(world.surreal, songs);
	remixes = new Remixes(world.surreal, world.storage, progress);
	const staydown = new Staydown(world.surreal, () => new Date());
	const findRemixSource = remixSourceFinder(world.surreal);
	levels = new LevelService(world.surreal, world.storage, staydown, undefined, {
		findRemixSource
	});
	owner = await world.createUser('maker');
	remixer = await world.createUser('remixer');
});

afterAll(async () => {
	await world.close();
});

describe('who may remix what', () => {
	it('refuses without the consent of the owner, which they can give for all levels', async () => {
		const id = await publishOriginal('No Consent', { remixAllowed: undefined });

		expect((await world.level(id))?.remixAllowed).toBeUndefined();
		await expect(remixes.start(remixer, id)).rejects.toMatchObject({ status: 404 });

		await levels.allowRemixes(owner);
		await expect(remixes.start(remixer, id)).resolves.toMatch(/^[a-f0-9]{32}$/);
	});

	it('refuses levels that are not public and visible', async () => {
		const unlisted = await publishOriginal('Unlisted', { visibility: 'unlisted' });
		const hidden = await publishOriginal('Hidden');
		await world.surreal.query(surql`UPDATE ${levelRecord(hidden)} SET moderation = 'hidden'`);
		const reported = await publishOriginal('Reported');
		await world.report(reported);

		for (const id of [unlisted, hidden, reported, 'unknownlevel']) {
			await expect(remixes.start(remixer, id)).rejects.toMatchObject({ status: 404 });
		}
	});

	it('refuses the own level', async () => {
		const id = await publishOriginal('Own');

		await expect(remixes.start(owner, id)).rejects.toMatchObject({ status: 409 });
	});
});

describe('the mapper in the file of a remix', () => {
	it('is the remixer where the original was generated, and stays for a level made by hand', async () => {
		const upload = createLevelUpload({ songName: 'Mapper Song', levelAuthorName: 'AutoChart' });
		const level = await readLevel(upload);
		const byHand = await levels.publish(owner, details('By Hand'), upload);
		const generated = await levels.publish(
			owner,
			details('Generated'),
			await writeLevel(recordGenerated(level))
		);

		const handmadeCopy = await copyOf(await remixes.start(remixer, byHand));
		const generatedCopy = await copyOf(await remixes.start(remixer, generated));

		expect(handmadeCopy.info.levelAuthorName).toBe('maker');
		expect(generatedCopy.info.levelAuthorName).toBe('remixer');
	});
});

describe('publishing a remix', () => {
	it('names the original, with or without what the browser says', async () => {
		const original = await publishOriginal('Source Song');
		const progressId = await remixes.start(remixer, original);
		const copy = await copyOf(progressId);

		const named = await publishCopy(copy, progressId, 'Named');
		const unnamed = await publishCopy(copy, '', 'Unnamed');

		for (const id of [named, unnamed]) {
			const links = await linksOf(id);
			expect(links.original).toMatchObject({ id: original, ownerName: 'maker' });
		}
		const titles = (await linksOf(original)).remixes.map((remix) => remix.title);
		expect(titles.sort()).toEqual(['Named', 'Unnamed']);
	});

	it('leaves other levels of the remixer alone', async () => {
		const original = await publishOriginal('Another Source');
		const progressId = await remixes.start(remixer, original);
		const own = await readLevel(createLevelUpload({ songName: 'Something Else' }));

		const id = await publishCopy(movedByHalfABeat(own), progressId);

		expect((await linksOf(id)).isRemix).toBe(false);
	});

	it('reveals nothing of an original that is not public anymore', async () => {
		const original = await publishOriginal('Soon Hidden');
		const progressId = await remixes.start(remixer, original);
		const id = await publishCopy(await copyOf(progressId), progressId);

		await levels.changeDetails(owner, original, details('Secret', { visibility: 'draft' }));
		expect(await linksOf(id)).toMatchObject({ isRemix: true, original: undefined });
		await levels.delete(owner, original);
		expect(await linksOf(id)).toMatchObject({ isRemix: true, original: undefined });
	});

	it('does not label the remix of a level made by hand', async () => {
		const original = await publishOriginal('By Hand');
		const progressId = await remixes.start(remixer, original);

		const id = await publishCopy(await copyOf(progressId), progressId);

		expect(await isLabelled(id)).toBe(false);
	});

	it('keeps the label of a generated level until a tenth is changed', async () => {
		const original = await publishGenerated('Machine Source');
		const progressId = await remixes.start(remixer, original);
		const copy = await copyOf(progressId);

		const id = await publishCopy(copy, progressId);
		expect(await isLabelled(id)).toBe(true);

		const stripped = await publishCopy(withoutRecords(copy), progressId);
		expect(await isLabelled(stripped)).toBe(true);

		const upload = await writeLevel(withoutRecords(withoutNotes(copy, 3)));
		await levels.replace(remixer, id, details('Little Changed'), upload);
		expect(await isLabelled(id)).toBe(true);

		const changed = await writeLevel(withoutNotes(copy, 4));
		await levels.replace(remixer, id, details('Changed'), changed);
		expect(await isLabelled(id)).toBe(false);
		expect((await linksOf(id)).original?.id).toBe(original);
	});

	it('forgets what it noted down when the account goes', async () => {
		await remixes.removeAllOf(remixer.id);

		const [rows] = await world.surreal.query<[unknown[]]>(surql`SELECT id FROM remixSource`);
		expect(rows).toEqual([]);
	});
});
