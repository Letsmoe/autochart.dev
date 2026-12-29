import { surql } from 'surrealdb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { BadgeService } from '#lib/server/badges/badgeService.ts';
import { queryRows } from '#lib/server/db/client.ts';
import { levelRecord, userRecord } from '#lib/server/levels/levelRecords.ts';
import { playerRecord } from '#lib/server/rankings/rankingRecords.ts';
import { Rankings } from '#lib/server/rankings/rankings.ts';
import { createFileStorage } from '#lib/server/storage/blobStorage.ts';
import { consentVersion } from '#lib/shared/rankings/consent.ts';
import { createTakedownWorld, type TakedownWorld } from '../support/takedownWorld';

let world: TakedownWorld;
let badges: BadgeService;
let rankings: Rankings;
let mapper: SessionUser;
let player: SessionUser;

beforeEach(async () => {
	world = await createTakedownWorld();
	badges = new BadgeService(world.surreal);
	rankings = new Rankings(world.surreal, createFileStorage('/tmp/badge-test'), () => new Date());
	mapper = await world.createUser('mapper');
	player = await world.createUser('player');
});

afterEach(async () => {
	await world.close();
});

function publish(songName = 'Fixture Song') {
	return world.publish(mapper, { songName, noteCount: 120 });
}

async function earned(user: SessionUser, viewer: SessionUser = user) {
	await badges.runJob();
	return (await badges.shelfOf(user.id, viewer.id)).earned;
}

/** A perfect play, as the rankings store one. */
async function perfectPlay(levelId: string) {
	const chart = {
		level: levelRecord(levelId),
		author: userRecord(mapper.id),
		versionNumber: 1,
		archiveHash: 'hash',
		characteristic: 'Standard',
		difficulty: 'Expert',
		stars: 1,
		starsVersion: 1,
		noteCount: 120,
		playedSeconds: 60,
		maxScore: 1000
	};
	await world.surreal.query(surql`CREATE chart:perfect CONTENT ${chart}`);
	await world.surreal.query(surql`CREATE play SET chart = chart:perfect,
		level = ${levelRecord(levelId)}, user = ${userRecord(player.id)}, score = 1000,
		accuracy = 1, missCount = 0, maxCombo = 120, movementHash = 'moves'`);
}

describe('badges', () => {
	it('are given for what an account did before, and announced once', async () => {
		await publish();
		expect(await earned(mapper)).toEqual(['firstLevel', 'byHand']);
		expect(await badges.newsOf(mapper.id)).toEqual(['firstLevel', 'byHand']);
		await badges.markSeen(mapper.id);
		await badges.runJob();
		expect(await badges.newsOf(mapper.id)).toEqual([]);
	});

	it('go with the level, and come back without being news', async () => {
		const id = await publish();
		await badges.runJob();
		await badges.markSeen(mapper.id);
		await world.surreal.query(surql`UPDATE ${levelRecord(id)} SET visibility = 'unlisted'`);
		expect(await earned(mapper)).toEqual([]);
		await world.surreal.query(surql`UPDATE ${levelRecord(id)} SET visibility = 'public'`);
		expect(await earned(mapper)).toEqual(['firstLevel', 'byHand']);
		expect(await badges.newsOf(mapper.id)).toEqual([]);
	});

	it('go with a deleted level', async () => {
		const id = await publish();
		await badges.runJob();
		await world.levels.delete(mapper, id);
		expect(await earned(mapper)).toEqual([]);
	});

	it('from plays need the agreement to the leaderboards and go with it', async () => {
		await perfectPlay(await publish());
		expect(await earned(player)).toEqual([]);
		await rankings.agree(player.id, consentVersion);
		expect(await earned(player)).toEqual(['fullCombo', 'sharp']);
		await rankings.withdraw(player.id);
		const stored = await queryRows(
			world.surreal,
			surql`SELECT * FROM badge WHERE user = ${userRecord(player.id)}`
		);
		expect(stored).toEqual([]);
		expect(await world.surreal.query(surql`SELECT * FROM ${playerRecord(player.id)}`)).toEqual([
			[]
		]);
	});

	it('are gone when a play is rejected', async () => {
		await perfectPlay(await publish());
		await rankings.agree(player.id, consentVersion);
		expect(await earned(player)).toEqual(['fullCombo', 'sharp']);
		await world.surreal.query(surql`UPDATE play SET verification = 'rejected'`);
		expect(await earned(player)).toEqual([]);
	});

	it('can be hidden from others', async () => {
		await publish();
		await badges.runJob();
		await badges.setHidden(mapper.id, true);
		expect(await earned(mapper, player)).toEqual([]);
		expect(await earned(mapper)).toEqual(['firstLevel', 'byHand']);
		await badges.setHidden(mapper.id, false);
		expect(await earned(mapper, player)).toEqual(['firstLevel', 'byHand']);
	});

	it('are removed with the account', async () => {
		await publish();
		await badges.runJob();
		await badges.setHidden(mapper.id, true);
		await badges.removeAllOf(mapper.id);
		const left = await queryRows(world.surreal, surql`SELECT * FROM badge, badgeSetting`);
		expect(left).toEqual([]);
	});
});
