import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { surql, type Surreal } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readLevel } from '#lib/level/index.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst } from '#lib/server/db/client.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { Friends } from '#lib/server/friends/friends.ts';
import { HeadsetFriends } from '#lib/server/friends/headsetFriends.ts';
import { levelRecord, userRecord } from '#lib/server/levels/levelRecords.ts';
import { LevelService } from '#lib/server/levels/levelService.ts';
import { chartObjects, type ChartObject } from '#lib/server/rankings/chartObjects.ts';
import { Rankings } from '#lib/server/rankings/rankings.ts';
import { createFileStorage, type BlobStorage } from '#lib/server/storage/blobStorage.ts';
import { Staydown } from '#lib/server/takedowns/staydown.ts';
import { consentVersion } from '#lib/shared/rankings/consent.ts';
import { createLevelUpload, ownSong } from '../support/levelFixture';
import { recordedPlay, recordingFile, type PlayOptions } from '../support/recordedPlay';
import { createTestDatabase } from '../support/testDatabase';

const origin = 'https://levels.example.org';
const minute = 60_000;
let now = Date.now();
let seed = 0;
let surreal: Surreal;
let remove: () => Promise<void>;
let directory: string;
let storage: BlobStorage;
let levels: LevelService;
let rankings: Rankings;
let friends: Friends;
let headsetFriends: HeadsetFriends;

interface PublishedChart {
	id: string;
	levelHash: string;
	objects: ChartObject[];
}

async function createUser(name: string): Promise<SessionUser> {
	const id = `u${crypto.randomUUID().slice(0, 8)}`;
	const user = { name, email: `${id}@example.org`, role: 'user', emailVerified: true };
	const stored = { ...user, suspended: false, createdAt: new Date(), updatedAt: new Date() };
	await surreal.query(surql`CREATE ${userRecord(id)} CONTENT ${stored}`);
	return { id, ...user, suspended: false };
}

async function createPlayer(name: string): Promise<SessionUser> {
	const player = await createUser(name);
	await rankings.agree(player.id, consentVersion);
	return player;
}

async function befriend(first: SessionUser, second: SessionUser) {
	await friends.request(first.id, second.id);
	await friends.accept(second.id, first.id);
}

async function publish(title: string): Promise<PublishedChart> {
	const author = await createUser('author');
	const upload = createLevelUpload({ songName: title, noteCount: 120 });
	const details = { title, description: '', tags: [], visibility: 'public' as const, ...ownSong };
	const id = await levels.publish(author, details, upload);
	await rankings.runJob();
	const level = await queryFirst<{ archiveHash: string }>(
		surreal,
		surql`SELECT archiveHash FROM ${levelRecord(id)}`
	);
	const levelHash = String(level?.archiveHash);
	const { difficulties, info } = await readLevel((await storage.get(levelHash)) as Uint8Array);
	return { id, levelHash, objects: chartObjects(difficulties[0], info.beatsPerMinute) };
}

async function submit(player: SessionUser, chart: PublishedChart, options: PlayOptions = {}) {
	const [ticket] = await rankings.openTickets(player.id, 'headset');
	now += 5 * minute;
	seed++;
	const head = { ticket, levelHash: chart.levelHash, difficulty: 'Expert' };
	const play = recordedPlay(chart.objects, head, { seed, ...options });
	return rankings.submit(player.id, recordingFile(play));
}

beforeAll(async () => {
	({ surreal, remove } = await createTestDatabase());
	await runMigrations(surreal);
	directory = await mkdtemp(join(tmpdir(), 'autochart-headset-friends-'));
	storage = createFileStorage(directory);
	const clock = () => new Date(now);
	rankings = new Rankings(surreal, storage, clock);
	levels = new LevelService(surreal, storage, new Staydown(surreal, clock), (id) =>
		rankings.removeLevel(id)
	);
	friends = new Friends(surreal);
	headsetFriends = new HeadsetFriends(surreal, friends, origin);
});

afterAll(async () => {
	await remove();
	await rm(directory, { recursive: true, force: true });
});

describe('friends on the headset', () => {
	it('come with their places on leaderboards and where they are ahead', async () => {
		const [anna, ben] = [await createPlayer('Anna'), await createPlayer('Ben')];
		const [first, second] = [await publish('First'), await publish('Second')];
		await befriend(anna, ben);
		await submit(anna, first, { missed: [1, 2, 3] });
		await submit(ben, first);
		await submit(ben, second);

		const { friends: listed, requests } = await headsetFriends.list(anna.id);
		expect(requests).toEqual([]);
		expect(listed).toMatchObject([{ id: ben.id, name: 'Ben', beatCount: 1 }]);
		expect(listed[0].plays.map(({ level }) => level.title)).toEqual(['Second', 'First']);
		expect(listed[0].plays[0]).toMatchObject({ beatsYou: false, difficulty: 'Expert' });
		expect(listed[0].plays[1].ownAccuracy).toBeLessThan(listed[0].plays[1].accuracy);
		expect(listed[0].plays[0].level.archiveUrl).toContain(`${origin}/api/files/`);

		const recent = await headsetFriends.recentPlays(anna.id, ben.id);
		expect(recent.plays).toHaveLength(2);
		expect(recent.beatYou.map(({ level }) => level.title)).toEqual(['First']);
	});

	it('are without plays when they are not on the leaderboards or hid the level', async () => {
		const [anna, ben, carl] = [
			await createPlayer('Anna'),
			await createPlayer('Ben'),
			await createPlayer('Carl')
		];
		const chart = await publish('Gone');
		await befriend(anna, ben);
		await befriend(anna, carl);
		await submit(ben, chart);
		await submit(carl, chart);
		await rankings.withdraw(ben.id);
		await surreal.query(surql`UPDATE ${levelRecord(chart.id)} SET visibility = 'unlisted'`);

		const { friends: listed } = await headsetFriends.list(anna.id);
		expect(listed.map(({ name, plays }) => [name, plays])).toEqual([
			['Ben', []],
			['Carl', []]
		]);
		expect((await headsetFriends.recentPlays(anna.id, carl.id)).plays).toEqual([]);
	});

	it('show nothing to who is not a friend or was blocked', async () => {
		const [anna, ben] = [await createPlayer('Anna'), await createPlayer('Ben')];
		await expect(headsetFriends.recentPlays(anna.id, ben.id)).rejects.toMatchObject({
			status: 404
		});
		await befriend(anna, ben);
		await friends.block(ben.id, anna.id);
		await expect(headsetFriends.recentPlays(anna.id, ben.id)).rejects.toMatchObject({
			status: 404
		});
		expect((await headsetFriends.list(anna.id)).friends).toEqual([]);
	});

	it('finds players of the rankings by name, without the blocked ones', async () => {
		const anna = await createPlayer('Searching');
		const found = await createPlayer('Findable One');
		const blocked = await createPlayer('Findable Two');
		await createUser('Findable Three');
		const chart = await publish('Ranked');
		await submit(found, chart);
		await submit(blocked, chart);
		await surreal.query(surql`UPDATE rankingPlayer SET groove = 10
			WHERE user IN ${[userRecord(found.id), userRecord(blocked.id)]}`);
		await friends.block(blocked.id, anna.id);

		expect(await headsetFriends.findPlayers(anna.id, ' findable ')).toEqual([
			{ id: found.id, name: 'Findable One', relation: 'none' }
		]);
		expect(await headsetFriends.findPlayers(anna.id, 'searching')).toEqual([]);
		expect(await headsetFriends.findPlayers(anna.id, ' ')).toEqual([]);
	});
});
