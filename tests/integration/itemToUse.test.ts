import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { PatternService } from '#lib/server/patterns/patternService.ts';
import { StageService } from '#lib/server/stages/stageService.ts';
import { readItemToUse } from '#lib/server/workshop/itemToUse.ts';
import { emptyShow } from '#lib/elements/model.ts';
import { stageColors } from '#lib/preview/colors.ts';
import { writtenStage } from '#lib/stages/stageContent.ts';
import { tinyPng } from '../support/levelFixture';
import { createTakedownWorld, type TakedownWorld } from '../support/takedownWorld';

let world: TakedownWorld;
let maker: SessionUser;

beforeEach(async () => {
	world = await createTakedownWorld();
	maker = await world.createUser('maker');
});

afterEach(async () => {
	await world.close();
});

const patternContent = {
	notes: [{ beat: 0, x: 1, y: 0, color: 0, direction: 1, angleOffset: 0 }],
	bombs: [],
	walls: [],
	arcs: [],
	chains: []
};

function chosen(parameters: Record<string, string>, user?: SessionUser) {
	return readItemToUse(world.surreal, new URLSearchParams(parameters), user);
}

async function createStage(isPublic: boolean) {
	const environmentName = 'DefaultEnvironment';
	const show = { ...emptyShow, elements: [{ id: 'box', kind: 'box' as const }] };
	const content = writtenStage({ environmentName, colors: stageColors(environmentName), show });
	const upload = { name: 'Neon gate', isPublic, content, picture: tinyPng() };
	return new StageService(world.surreal).create(maker, upload);
}

describe('what to use in the editor', () => {
	it('is the shared stage or pattern of the address', async () => {
		const patterns = new PatternService(world.surreal);
		const { id } = await patterns.create(maker, 'Quick stream', patternContent);
		await patterns.change(maker, id, { name: 'Quick stream', tags: [], isPublic: true });
		const stage = await createStage(true);

		expect(await chosen({ pattern: id })).toMatchObject({ kind: 'pattern', pattern: { id } });
		expect(await chosen({ stage: stage.id })).toMatchObject({
			kind: 'stage',
			stage: { id: stage.id, name: 'Neon gate' }
		});
	});

	it('is nothing for what is private, missing or not asked for', async () => {
		const { id } = await new PatternService(world.surreal).create(maker, 'Mine', patternContent);
		const stage = await createStage(false);

		expect(await chosen({ pattern: id })).toBeUndefined();
		expect(await chosen({ stage: stage.id })).toBeUndefined();
		expect(await chosen({ pattern: id }, maker)).toMatchObject({ kind: 'pattern' });
		expect(await chosen({ stage: 'nothing000000000' })).toBeUndefined();
		expect(await chosen({})).toBeUndefined();
	});
});
