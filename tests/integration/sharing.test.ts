import { surql } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { findLevel, levelRecord, userRecord } from '#lib/server/levels/levelRecords.ts';
import { sharingOf } from '#lib/server/levels/sharing.ts';
import { createTakedownWorld, siteAddress, type TakedownWorld } from '../support/takedownWorld';

let world: TakedownWorld;
let id: string;
let ownerId: string;

async function sharingAfter(change: Record<string, unknown>) {
	const before = { visibility: 'public', moderation: 'visible', takenDown: false };
	await world.surreal.query(surql`UPDATE ${levelRecord(id)} MERGE ${{ ...before, ...change }}`);
	const level = await findLevel(world.surreal, id);
	if (!level) throw new Error('The level is gone');
	return sharingOf(level, siteAddress);
}

beforeAll(async () => {
	world = await createTakedownWorld();
	const owner = await world.createUser('maker');
	ownerId = owner.id;
	id = await world.publish(owner, { songName: 'Night Drive' });
});

afterAll(async () => {
	await world.close();
});

describe('sharing a level with other websites', () => {
	it('offers what anybody can see', async () => {
		const shared = await sharingAfter({});

		expect(shared?.pageUrl).toBe(`${siteAddress}/levels/${id}`);
		expect(shared?.coverUrl).toMatch(/\/api\/files\/[0-9a-f]{64}\.jpg$/);
		expect(shared?.embedCode).toContain(`src="${siteAddress}/embed/levels/${id}"`);
		expect(await sharingAfter({ visibility: 'unlisted' })).toBeDefined();
	});

	it('offers nothing of what a stranger may not see', async () => {
		const hidden = [
			{ visibility: 'draft' },
			{ moderation: 'hidden' },
			{ moderation: 'removed' },
			{ takenDown: true }
		];
		for (const change of hidden) {
			expect(await sharingAfter(change)).toBeUndefined();
		}
	});

	it('offers nothing of a suspended account', async () => {
		await world.surreal.query(surql`UPDATE ${userRecord(ownerId)} SET suspended = true`);

		expect(await sharingAfter({})).toBeUndefined();
	});
});
