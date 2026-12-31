import { strFromU8, strToU8, zipSync } from 'fflate';
import { surql } from 'surrealdb';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { levelRecord, userRecord } from '#lib/server/levels/levelRecords.ts';
import { findMissingUses, levelsUsing, type LevelUses } from '#lib/server/levels/levelUses.ts';
import { PatternService } from '#lib/server/patterns/patternService.ts';
import { sharedIdOf } from '#lib/shared/patterns.ts';
import { levelFiles, ownSong, tinyPng } from '../support/levelFixture';
import { makeSong } from '../support/songs';
import { createTakedownWorld, type TakedownWorld } from '../support/takedownWorld';

const stage = 'stage00000000001';
const shape = 'shape00000000001';
const saber = 'saber00000000001';

let world: TakedownWorld;
let maker: SessionUser;
let taker: SessionUser;

beforeEach(async () => {
	world = await createTakedownWorld();
	maker = await world.createUser('maker');
	taker = await world.createUser('taker');
});

afterEach(async () => {
	await world.close();
});

function publish(visibility: 'public' | 'unlisted'): Promise<string> {
	const elements = [{ id: `stage.${stage}.abc`, kind: 'uploaded', shape }];
	const files = levelFiles();
	const info = JSON.parse(strFromU8(files['Info.dat'])) as object;
	const _customData = { _autoChartSaber: { version: 1, source: 'published', id: saber } };
	const upload = zipSync({
		...files,
		'Info.dat': strToU8(JSON.stringify({ ...info, _customData })),
		'Chart.elements.dat': strToU8(JSON.stringify({ version: 1, elements })),
		'song.egg': makeSong('Fixture Song'),
		'cover.png': tinyPng()
	});
	const details = { title: 'Gated', description: '', tags: [], visibility, ...ownSong };
	return world.levels.publish(taker, details, upload);
}

async function idsUsing(field: keyof LevelUses, id: string, user?: SessionUser) {
	const { levels, total } = await levelsUsing(world.surreal, { field, id }, user, null);
	expect(total).toBe(levels.length);
	return levels.map((level) => level.id);
}

it('lists the public levels that use something, but not across a block', async () => {
	const id = await publish('public');
	await publish('unlisted');
	expect(await idsUsing('usedSabers', saber)).toEqual([id]);
	expect(await idsUsing('usedStages', stage)).toEqual([id]);
	expect(await idsUsing('usedShapes', shape, maker)).toEqual([id]);
	expect(await idsUsing('usedPatterns', stage)).toEqual([]);

	const block = { blocker: userRecord(maker.id), blocked: userRecord(taker.id) };
	await world.surreal.query(surql`CREATE playerBlock CONTENT ${block}`);
	expect(await idsUsing('usedShapes', shape, maker)).toEqual([]);
});

it('finds out about levels that were published before', async () => {
	const id = await publish('public');
	await world.surreal.query(
		surql`UPDATE ${levelRecord(id)}
			SET usedSabers = NONE, usedStages = NONE, usedShapes = NONE, usedPatterns = NONE`
	);
	expect(await idsUsing('usedStages', stage)).toEqual([]);
	await findMissingUses(world.surreal, world.storage);
	expect(await idsUsing('usedSabers', saber)).toEqual([id]);
	expect(await idsUsing('usedStages', stage)).toEqual([id]);
	expect(await idsUsing('usedShapes', shape)).toEqual([id]);
});

it('knows which pattern an adopted one is a copy of', async () => {
	const patterns = new PatternService(world.surreal);
	const notes = [{ beat: 0, x: 1, y: 0, color: 0, direction: 1, angleOffset: 0 }];
	const content = { notes, bombs: [], walls: [], arcs: [], chains: [] };
	const { id } = await patterns.create(maker, 'Quick stream', content);
	await patterns.change(maker, id, { name: 'Quick stream', tags: [], isPublic: true });
	const copy = await patterns.adopt(taker, id);
	expect(sharedIdOf(copy)).toBe(id);
	const again = await patterns.create(taker, 'Moved into the account', copy.content);
	expect(sharedIdOf(again)).toBe(id);
});
