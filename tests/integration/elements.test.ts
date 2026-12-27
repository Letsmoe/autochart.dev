import { strToU8, unzipSync, zipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { kindName, newElement } from '#lib/elements/kinds.ts';
import { saberOf, withSaber } from '#lib/elements/levelData.ts';
import {
	elementKinds,
	emptyShow,
	showLimits,
	type Cue,
	type ElementShow,
	type StageCue
} from '#lib/elements/model.ts';
import { sharesShow, showOf, withShow } from '#lib/elements/showFiles.ts';
import { readLevel, writeLevel, type Level } from '#lib/level/index.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import type { LevelDetails } from '#lib/server/levels/levelInput.ts';
import { LevelsInProgress } from '#lib/server/levels/levelsInProgress.ts';
import { ProgressSongs } from '#lib/server/levels/progressSongs.ts';
import { AccountSongFiles } from '#lib/server/songs/accountSongFiles.ts';
import { newProgressId } from '#lib/shared/levelsInProgress.ts';
import { createLevelUpload, ownSong } from '../support/levelFixture';
import { createTakedownWorld, type TakedownWorld } from '../support/takedownWorld';

const cue: Cue = { beat: 4, duration: 2, easing: 'outQuad', delay: 0.25, position: [1, 2, -30] };
const stageCue: StageCue = { beat: 8, duration: 1, easing: 'inOutSine', brightness: 0 };
const elements = elementKinds
	.filter((kind) => kind !== 'uploaded')
	.map((kind) => ({ ...newElement(kind, `the-${kind}`), cues: [cue] }));
const show: ElementShow = {
	elements,
	groups: [{ id: 'both', members: ['the-ring', { id: 'the-box', from: 2 }], cues: [cue] }],
	paths: {},
	stage: [stageCue]
};
const saber = { source: 'own', id: 'helix' } as const;
const smallCover = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const details: LevelDetails = {
	title: 'Lit',
	description: '',
	tags: [],
	visibility: 'public',
	...ownSong
};

let world: TakedownWorld;
let owner: SessionUser;

beforeAll(async () => {
	world = await createTakedownWorld();
	owner = await world.createUser('maker');
});

afterAll(async () => {
	await world.close();
});

async function decorated(songName: string, elementShow = show): Promise<Level> {
	const level = await readLevel(createLevelUpload({ songName }));
	return withSaber(withShow(level, level.difficulties, elementShow), saber);
}

async function published(id: string): Promise<Level> {
	const level = await world.level(id);
	const archive = await world.storage.get(level?.archiveHash || '');
	return readLevel(new Uint8Array(archive || []));
}

/** A level whose show another program could have written. */
function uploadWith(stored: unknown): Uint8Array {
	const files = unzipSync(createLevelUpload());
	return zipSync({ ...files, 'Chart.elements.dat': strToU8(JSON.stringify(stored)) });
}

describe('light elements and the recommended saber', () => {
	it('are published with the level and its next version', async () => {
		const id = await world.levels.publish(owner, details, await writeLevel(await decorated('One')));
		const first = await published(id);
		expect(showOf(first.difficulties[0])).toEqual(show);
		expect(saberOf(first)).toEqual(saber);

		const smaller = { ...emptyShow, elements: elements.slice(0, 2) };
		const next = await decorated('One', smaller);
		await world.levels.replace(owner, id, details, await writeLevel(next));
		expect(showOf((await published(id)).difficulties[0])).toEqual(smaller);
	});

	it('are kept once for difficulties that share them', async () => {
		const level = await decorated('Shared');
		const [expert] = level.difficulties;
		const difficulties = [expert, { ...expert, name: 'Hard', fileName: '' }];
		const written = await writeLevel({ ...level, difficulties });
		const names = Object.keys(unzipSync(written)).filter((name) => name.includes('.elements.'));
		expect(names).toHaveLength(2);

		const id = await world.levels.publish(owner, details, written);
		const [first, second] = (await published(id)).difficulties;
		expect(showOf(first)).toEqual(show);
		expect(sharesShow(first, second)).toBe(true);
	});

	it('stay in a level in progress', async () => {
		const files = new AccountSongFiles(world.surreal, world.storage);
		const songs = new ProgressSongs(world.surreal, files, () => Promise.resolve(false));
		const progress = new LevelsInProgress(world.surreal, songs);
		const id = newProgressId();
		await progress.save(owner, id, {
			content: await writeLevel(await decorated('Two')),
			cover: smallCover,
			publishedId: '',
			basedOn: 0
		});

		const { content } = await progress.content(owner, id);
		const level = await readLevel(content);
		expect(showOf(level.difficulties[0])).toEqual(show);
		expect(saberOf(level)).toEqual(saber);
	});

	it('keep a level from being published if they are not what they should be', async () => {
		const [element] = elements;
		const row = { type: 'row', count: showLimits.copies + 1 };
		const wrong = [
			{ version: 99, elements: [] },
			{ version: 1, elements: [{ ...element, arrangement: row }] },
			{ version: 1, elements: [{ ...element, kind: 'constructor' }] },
			{ version: 1, elements: [{ ...element, position: [0, 'high', 0] }] },
			{ version: 1, elements: [element, element] },
			{ version: 1, elements: [], groups: [{ id: 'one', members: ['nobody'] }] },
			{ version: 1, sameAs: 'Chart' }
		];
		for (const stored of wrong) {
			const attempt = world.levels.publish(owner, details, uploadWith(stored));
			await expect(attempt).rejects.toMatchObject({ status: 422 });
		}
	});

	it('have a name for each kind', () => {
		expect(new Set(elementKinds.map(kindName)).size).toBe(elementKinds.length);
	});
});
