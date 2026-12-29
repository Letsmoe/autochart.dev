import { surql } from 'surrealdb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { countOpenWork } from '#lib/server/admin/overview.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryRows } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { listOpenReports, listSettledReports } from '#lib/server/moderation/reportQueue.ts';
import { setPatternModeration } from '#lib/server/patterns/patternDecision.ts';
import {
	canViewPattern,
	findPattern,
	listPatternsOf,
	patternRecord,
	searchPatterns
} from '#lib/server/patterns/patternRecords.ts';
import { PatternService } from '#lib/server/patterns/patternService.ts';
import { holdsBorrowed, patternLimits } from '#lib/shared/patterns.ts';
import { createTakedownWorld, type TakedownWorld } from '../support/takedownWorld';

let world: TakedownWorld;
let patterns: PatternService;
let maker: SessionUser;
let taker: SessionUser;
let admin: SessionUser;

beforeEach(async () => {
	world = await createTakedownWorld();
	patterns = new PatternService(world.surreal);
	maker = await world.createUser('maker');
	taker = await world.createUser('taker');
	admin = await world.createUser('admin', 'admin');
});

afterEach(async () => {
	await world.close();
});

const content = {
	notes: [{ beat: 0, x: 1, y: 0, color: 0, direction: 1, angleOffset: 0 }],
	bombs: [],
	walls: [],
	arcs: [],
	chains: []
};

function share(id: string, user = maker, name = 'Quick stream') {
	return patterns.change(user, id, { name, tags: ['Stream'], isPublic: true });
}

async function shared(): Promise<string> {
	const { id } = await patterns.create(maker, 'Quick stream', content);
	await share(id);
	return id;
}

function search(query = '') {
	return searchPatterns(world.surreal, new URLSearchParams({ query }));
}

function moderate(id: string, state: 'visible' | 'hidden' | 'removed') {
	return setPatternModeration(world.surreal, { admin, targetId: id, note: 'rude' }, state);
}

async function report(id: string) {
	const content = {
		reason: 'offensive',
		details: '',
		pattern: patternRecord(id),
		patternTitle: 'Quick stream',
		reporter: userRecord(taker.id)
	};
	await world.surreal.query(surql`CREATE patternReport CONTENT ${content}`);
}

describe('patterns', () => {
	it("are their owner's until they are shared", async () => {
		const { id } = await patterns.create(maker, 'Quick stream', content);
		expect(await listPatternsOf(world.surreal, maker.id)).toMatchObject([{ id, content }]);
		expect((await search()).patterns).toEqual([]);
		await expect(patterns.adopt(taker, id)).rejects.toThrow('no such pattern');
		await expect(patterns.delete(taker, id)).rejects.toThrow('no such pattern');
		await expect(share(id, taker)).rejects.toThrow('no such pattern');
		const found = await findPattern(world.surreal, id);
		expect(canViewPattern(found!, undefined)).toBe(false);
		expect(canViewPattern(found!, maker)).toBe(true);
	});

	it('are found by name and tag once shared', async () => {
		const id = await shared();
		for (const query of ['', 'quick', 'strea']) {
			expect((await search(query)).patterns).toMatchObject([
				{ id, ownerName: 'maker', tags: ['stream'] }
			]);
		}
		expect((await search('walls')).patterns).toEqual([]);
	});

	it("are somebody else's notes once taken over, and cannot be shared by the taker", async () => {
		const copy = await patterns.adopt(taker, await shared());
		expect(copy.isAdopted).toBe(true);
		expect(holdsBorrowed(copy.content)).toBe(true);
		await expect(share(copy.id, taker)).rejects.toThrow("somebody else's");
		const resaved = await patterns.create(taker, 'Mine now', copy.content);
		await expect(share(resaved.id, taker)).rejects.toThrow("somebody else's");
	});

	it('are limited for each account', async () => {
		for (let count = 0; count < patternLimits.patternsPerUser; count++) {
			await patterns.create(maker, `Pattern ${count}`, content);
		}
		await expect(patterns.create(maker, 'One more', content)).rejects.toThrow('up to 100');
	});

	it('refuse what is not a pattern', async () => {
		await expect(patterns.create(maker, '', content)).rejects.toThrow('name');
		await expect(patterns.create(maker, 'Broken', { notes: 1 })).rejects.toThrow();
		const { id } = await patterns.create(maker, 'Fine', content);
		const tags = ['a', 'b', 'c', 'd'];
		await expect(
			patterns.change(maker, id, { name: 'Fine', tags, isPublic: true })
		).rejects.toThrow('Up to 3 tags');
	});
});

describe('moderation of patterns', () => {
	it('takes reports into the queue and settles them', async () => {
		const id = await shared();
		await report(id);
		expect((await countOpenWork(world.surreal)).reports).toBe(1);
		expect(await listOpenReports(world.surreal)).toMatchObject([
			{ kind: 'pattern', subjectId: id, subjectTitle: 'Quick stream', subjectOwnerId: maker.id }
		]);
		await moderate(id, 'hidden');
		expect((await search()).patterns).toEqual([]);
		const settled = await listSettledReports(world.surreal, 0);
		expect(settled.reports).toMatchObject([{ outcome: 'hidden', decidedBy: 'admin' }]);
		const log = await queryRows(world.surreal, surql`SELECT VALUE action FROM moderationLog`);
		expect(log).toEqual(['hide pattern']);
	});

	it('keeps a removed pattern from being shared again', async () => {
		const id = await shared();
		await moderate(id, 'removed');
		await expect(share(id)).rejects.toThrow('removed by a moderator');
		await expect(patterns.delete(maker, id)).rejects.toThrow('removed by a moderator');
		const again = await patterns.create(maker, 'Again', content);
		await expect(share(again.id)).rejects.toThrow('A moderator removed this pattern.');
		await moderate(id, 'visible');
		await share(again.id);
		expect((await search()).patterns).toHaveLength(2);
	});

	it('hides what a suspended account shared', async () => {
		await shared();
		await world.surreal.query(surql`UPDATE ${userRecord(maker.id)} SET suspended = true`);
		expect((await search()).patterns).toEqual([]);
	});

	it('loses the patterns and the name on reports with the account', async () => {
		const id = await shared();
		await report(id);
		await patterns.removeUserContent(maker.id);
		await patterns.removeUserContent(taker.id);
		expect(await findPattern(world.surreal, id)).toBeUndefined();
		const settled = await listSettledReports(world.surreal, 0);
		expect(settled.reports).toMatchObject([{ outcome: 'deleted' }]);
		expect(settled.reports[0].reporterName).toBeUndefined();
	});
});
