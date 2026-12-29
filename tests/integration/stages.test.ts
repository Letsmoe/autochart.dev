import { strToU8, zipSync } from 'fflate';
import { surql } from 'surrealdb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { countOpenWork } from '#lib/server/admin/overview.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryRows } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { listOpenReports, listSettledReports } from '#lib/server/moderation/reportQueue.ts';
import { findStageMakers, readStageMakers } from '#lib/server/stages/stageCredits.ts';
import { setStageModeration } from '#lib/server/stages/stageDecision.ts';
import {
	findViewableStage,
	listStagesOf,
	readPicture,
	searchStages,
	stageRecord
} from '#lib/server/stages/stageRecords.ts';
import { StageService } from '#lib/server/stages/stageService.ts';
import { stageLimits } from '#lib/shared/stages.ts';
import { writtenStage, type StageContent } from '#lib/stages/stageContent.ts';
import { levelFiles, ownSong, tinyPng } from '../support/levelFixture';
import { makeSong } from '../support/songs';
import { createTakedownWorld, type TakedownWorld } from '../support/takedownWorld';

let world: TakedownWorld;
let stages: StageService;
let maker: SessionUser;
let taker: SessionUser;
let admin: SessionUser;

beforeEach(async () => {
	world = await createTakedownWorld();
	stages = new StageService(world.surreal);
	maker = await world.createUser('maker');
	taker = await world.createUser('taker');
	admin = await world.createUser('admin', 'admin');
});

afterEach(async () => {
	await world.close();
});

const colors = {
	saberLeft: '#ff0000',
	saberRight: '#0000ff',
	environmentLeft: '#00ff00',
	environmentRight: '#00ffff',
	boostLeft: '#ffff00',
	boostRight: '#ff00ff',
	obstacle: '#ffffff'
};

function contentOf(elementId = 'box', shape?: string): StageContent {
	const element = { id: elementId, kind: 'box' as const };
	let elements: StageContent['show']['elements'] = [element];
	if (shape) elements = [{ id: elementId, kind: 'uploaded', shape }];
	return {
		environmentName: 'DefaultEnvironment',
		colors,
		show: { elements, groups: [], paths: {}, stage: [] }
	};
}

function save(user = maker, { isPublic = true, content = contentOf() } = {}) {
	const upload = { name: 'Neon gate', isPublic, content: writtenStage(content) };
	return stages.create(user, { ...upload, picture: tinyPng() });
}

function search(user?: SessionUser, query = '') {
	return searchStages(world.surreal, new URLSearchParams({ query }), user);
}

function moderate(id: string, state: 'visible' | 'hidden' | 'removed') {
	return setStageModeration(world.surreal, { admin, targetId: id, note: 'rude' }, state);
}

function block(blocker: SessionUser, blocked: SessionUser) {
	const content = { blocker: userRecord(blocker.id), blocked: userRecord(blocked.id) };
	return world.surreal.query(surql`CREATE playerBlock CONTENT ${content}`);
}

async function createShape(owner: SessionUser, visibility: string, triangles = 12) {
	const id = 'shape000000000000001';
	const content = {
		kind: 'shape',
		owner: userRecord(owner.id),
		title: 'Gem',
		description: '',
		visibility,
		modelHash: 'a'.repeat(64),
		modelSize: 1000,
		triangles,
		licenceVersion: '1',
		licenceAcceptedAt: new Date(),
		updatedAt: new Date(),
		searchText: 'Gem'
	};
	await world.surreal.query(surql`CREATE type::record('saber', ${id}) CONTENT ${content}`);
	return id;
}

async function createLevel(owner: SessionUser, stageMakers: unknown[]) {
	const id = await world.publish(owner);
	await world.surreal.query(
		surql`UPDATE type::record('level', ${id}) SET stageMakers = ${stageMakers}`
	);
	return id;
}

describe('saved stages', () => {
	it("are their owner's until they are shared", async () => {
		const { id } = await save(maker, { isPublic: false });
		expect(await listStagesOf(world.surreal, maker.id)).toMatchObject([{ id, isPublic: false }]);
		expect((await search(taker)).stages).toEqual([]);
		expect(await findViewableStage(world.surreal, id, taker)).toBeUndefined();

		await stages.change(maker, id, { name: ' Blue  gate ', isPublic: true });
		expect((await search(undefined, 'blue')).stages).toMatchObject([{ id, name: 'Blue gate' }]);
		expect(await findViewableStage(world.surreal, id, undefined)).toBeDefined();
	});

	it('keep a picture written anew', async () => {
		const { id } = await save();
		const picture = await readPicture(world.surreal, id);
		expect(Buffer.from(picture!.slice(8, 12)).toString()).toBe('WEBP');
	});

	it('refuse pictures that are none, and names that are too long', async () => {
		const upload = { name: 'Gate', isPublic: false, content: writtenStage(contentOf()) };
		const picture = new TextEncoder().encode('<svg/>');
		await expect(stages.create(maker, { ...upload, picture })).rejects.toThrow('picture');
		const name = 'x'.repeat(stageLimits.nameLength + 1);
		const long = { ...upload, name, picture: tinyPng() };
		await expect(stages.create(maker, long)).rejects.toThrow('characters');
	});

	it('can only be changed and deleted by their owner', async () => {
		const { id } = await save();
		await expect(stages.delete(taker, id)).rejects.toThrow('among yours');
		await expect(stages.change(taker, id, { name: 'Mine', isPublic: false })).rejects.toThrow(
			'among yours'
		);
		await stages.delete(maker, id);
		expect(await listStagesOf(world.surreal, maker.id)).toEqual([]);
		expect(await readPicture(world.surreal, id)).toBeUndefined();
	});

	it('are limited in number', async () => {
		for (let count = 0; count < stageLimits.stagesPerUser; count++) {
			await save(maker, { isPublic: false });
		}
		await expect(save()).rejects.toThrow('up to 30 stages');
	}, 60_000);

	it('count against the storage limit', async () => {
		const { id } = await save();
		const contentBytes = stageLimits.accountBytes - 10;
		await world.surreal.query(surql`CREATE stage SET owner = ${userRecord(maker.id)},
			name = 'Huge', environmentName = 'DefaultEnvironment', content = '{}', contentHash = 'x',
			contentBytes = ${contentBytes}, searchText = 'Huge'`);
		await expect(save()).rejects.toThrow('MB');
		expect(await findViewableStage(world.surreal, id, maker)).toBeDefined();
	});

	it('are hidden between players who blocked each other', async () => {
		const { id } = await save();
		await block(maker, taker);
		expect((await search(taker)).stages).toEqual([]);
		expect(await findViewableStage(world.surreal, id, taker)).toBeUndefined();
		expect((await search()).stages).toHaveLength(1);
	});

	it('take only shapes their maker may see, and share only shared ones', async () => {
		const shape = await createShape(taker, 'draft');
		const content = contentOf('gem', shape);
		await expect(save(maker, { isPublic: false, content })).rejects.toThrow('not available');
		await expect(save(taker, { content })).rejects.toThrow('not shared itself');
		await expect(save(taker, { isPublic: false, content })).resolves.toBeDefined();
	});

	it('limit the triangles of uploaded shapes', async () => {
		const shape = await createShape(maker, 'public', stageLimits.shapeTriangles + 1);
		const content = contentOf('gem', shape);
		await expect(save(maker, { content })).rejects.toThrow('too many copies');
	});

	it('of somebody else cannot be shared as own', async () => {
		const original = await save();
		const content = contentOf(`stage.${original.id}.abc`);
		await expect(save(taker, { content })).rejects.toThrow("somebody else's elements");
		await expect(save(taker, { isPublic: false, content })).resolves.toBeDefined();
		await expect(save(maker, { content })).resolves.toBeDefined();
	});

	it('that a moderator removed cannot be shared again', async () => {
		const { id } = await save();
		await moderate(id, 'removed');
		expect((await search()).stages).toEqual([]);
		await expect(stages.delete(maker, id)).rejects.toThrow('moderator');
		await expect(save(maker, { content: contentOf('another') })).rejects.toThrow(
			'A moderator removed'
		);
	});

	it('can be reported, and the report is settled by a decision', async () => {
		const { id } = await save();
		const content = {
			reason: 'offensive',
			details: '',
			stage: stageRecord(id),
			stageTitle: 'Neon gate',
			reporter: userRecord(taker.id)
		};
		await world.surreal.query(surql`CREATE stageReport CONTENT ${content}`);
		expect(await listOpenReports(world.surreal)).toMatchObject([
			{ kind: 'stage', subjectId: id, subjectOwnerId: maker.id }
		]);
		expect((await countOpenWork(world.surreal)).reports).toBe(1);

		await moderate(id, 'hidden');
		const { reports } = await listSettledReports(world.surreal, 0);
		expect(reports).toMatchObject([{ kind: 'stage', outcome: 'hidden' }]);
	});

	it('go with the account', async () => {
		await save();
		const level = await createLevel(taker, [userRecord(maker.id)]);
		await stages.removeUserContent(maker.id);
		expect(await listStagesOf(world.surreal, maker.id)).toEqual([]);
		const pictures = await queryRows(world.surreal, surql`SELECT * FROM stagePicture`);
		expect(pictures).toEqual([]);
		expect(await readStageMakers(world.surreal, level, undefined)).toEqual([]);
	});
});

describe('the makers a level names', () => {
	it('come from the ids of its elements when it is published', async () => {
		const { id } = await save();
		const element = { id: `stage.${id}.abc`, kind: 'box' };
		const show = JSON.stringify({ version: 1, elements: [element] });
		const upload = zipSync({
			...levelFiles(),
			'Chart.elements.dat': strToU8(show),
			'song.egg': makeSong('Fixture Song'),
			'cover.png': tinyPng()
		});
		const details = { title: 'Gated', description: '', tags: [], visibility: 'public' as const };
		const level = await world.levels.publish(taker, { ...details, ...ownSong }, upload);
		expect(await readStageMakers(world.surreal, level, undefined)).toMatchObject([
			{ id: maker.id }
		]);
	});

	it('are those of its stages, also after they are unshared', async () => {
		const { id } = await save();
		await stages.change(maker, id, { name: 'Neon gate', isPublic: false });
		const makers = await findStageMakers(world.surreal, [id], taker.id);
		expect(makers?.map(String)).toEqual([String(userRecord(maker.id))]);
		expect(await findStageMakers(world.surreal, [id], maker.id)).toBeUndefined();
	});

	it('stay with a new version once the stage is deleted', async () => {
		const { id } = await save();
		const level = await createLevel(taker, [userRecord(maker.id)]);
		await stages.delete(maker, id);
		const makers = await findStageMakers(world.surreal, [id], taker.id, level);
		expect(makers).toHaveLength(1);
	});

	it('are not named across a block', async () => {
		const level = await createLevel(taker, [userRecord(maker.id)]);
		expect(await readStageMakers(world.surreal, level, admin.id)).toMatchObject([{ id: maker.id }]);
		await block(admin, maker);
		expect(await readStageMakers(world.surreal, level, admin.id)).toEqual([]);
	});
});
