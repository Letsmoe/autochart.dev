import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { surql, type Surreal } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readLevel } from '#lib/level/index.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryRows } from '#lib/server/db/client.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { findLevel, userRecord } from '#lib/server/levels/levelRecords.ts';
import { LevelService } from '#lib/server/levels/levelService.ts';
import { chartObjects, type ChartObject } from '#lib/server/rankings/chartObjects.ts';
import { Rankings } from '#lib/server/rankings/rankings.ts';
import { createFileStorage, type BlobStorage } from '#lib/server/storage/blobStorage.ts';
import { Staydown } from '#lib/server/takedowns/staydown.ts';
import { consentVersion } from '#lib/shared/rankings/consent.ts';
import { createLevelUpload, ownSong } from '../support/levelFixture';
import { recordedPlay, recordingFile, type PlayOptions } from '../support/recordedPlay';
import { createTestDatabase } from '../support/testDatabase';

const minute = 60_000;
let now = Date.now();
let surreal: Surreal;
let remove: () => Promise<void>;
let directory: string;
let storage: BlobStorage;
let levels: LevelService;
let rankings: Rankings;
let admin: SessionUser;
let seed = 0;

interface Published {
	id: string;
	levelHash: string;
	objects: ChartObject[];
	owner: SessionUser;
}

async function createUser(name: string, role = 'user'): Promise<SessionUser> {
	const id = `${name}${crypto.randomUUID().slice(0, 8)}`;
	const user = { name, email: `${id}@example.org`, role, emailVerified: true, suspended: false };
	const stored = { ...user, createdAt: new Date(), updatedAt: new Date() };
	await surreal.query(surql`CREATE ${userRecord(id)} CONTENT ${stored}`);
	return { id, ...user };
}

async function createPlayer(allowsHints: boolean): Promise<SessionUser> {
	const player = await createUser('player');
	await rankings.agree(player.id, consentVersion);
	await rankings.setHints(player.id, allowsHints);
	return player;
}

function details(title: string) {
	return { title, description: '', tags: [], visibility: 'public' as const, ...ownSong };
}

async function currentVersion(id: string) {
	const level = await findLevel(surreal, id);
	const levelHash = String(level?.archiveHash);
	const archive = await storage.get(levelHash);
	const { difficulties, info } = await readLevel(archive as Uint8Array);
	return { levelHash, objects: chartObjects(difficulties[0], info.beatsPerMinute) };
}

async function publish(title: string): Promise<Published> {
	const owner = await createUser('owner');
	await rankings.agree(owner.id, consentVersion);
	const upload = createLevelUpload({ songName: title, noteCount: 120 });
	const id = await levels.publish(owner, details(title), upload);
	await rankings.runJob();
	return { id, owner, ...(await currentVersion(id)) };
}

async function submit(player: SessionUser, level: Published, options: PlayOptions = {}) {
	const [ticket] = await rankings.openTickets(player.id, 'headset');
	now += 5 * minute;
	seed++;
	const head = { ticket, levelHash: level.levelHash, difficulty: 'Expert' };
	const file = recordingFile(recordedPlay(level.objects, head, { seed, ...options }));
	return rankings.submit(player.id, file);
}

async function missedOf(level: Published) {
	const [difficulty] = await rankings.missedNotes(level.owner.id, level.id);
	return difficulty;
}

/** Five players who allow it, each missing the eighth note. */
async function fivePlayers(level: Published): Promise<SessionUser[]> {
	const players: SessionUser[] = [];
	for (let count = 0; count < 5; count += 1) {
		const player = await createPlayer(true);
		await submit(player, level, { missed: [7] });
		players.push(player);
	}
	return players;
}

async function storedResults(player: SessionUser) {
	return queryRows(
		surreal,
		surql`SELECT id FROM play WHERE user = ${userRecord(player.id)} AND noteResults != NONE`
	);
}

beforeAll(async () => {
	({ surreal, remove } = await createTestDatabase());
	await runMigrations(surreal);
	directory = await mkdtemp(join(tmpdir(), 'autochart-missed-'));
	storage = createFileStorage(directory);
	const clock = () => new Date(now);
	rankings = new Rankings(surreal, storage, clock);
	levels = new LevelService(surreal, storage, new Staydown(surreal, clock), (id) =>
		rankings.removeLevel(id)
	);
	admin = await createUser('Moderator', 'admin');
});

afterAll(async () => {
	await remove();
	await rm(directory, { recursive: true, force: true });
});

describe('where a level is missed', () => {
	it('keeps nothing of players who did not allow it', async () => {
		const level = await publish('Not Allowed');
		const player = await createPlayer(false);
		await submit(player, level, { missed: [7] });

		expect(await storedResults(player)).toEqual([]);
		expect(await missedOf(level)).toBeUndefined();
	});

	it('shows the maker their own plays without the permission', async () => {
		const level = await publish('Own Plays');
		await submit(level.owner, level, { missed: [7] });

		const found = await missedOf(level);
		expect(found).toMatchObject({ isFromOthers: false, difficulty: 'Expert' });
		expect(found.notes).toHaveLength(1);
		expect(found.notes[0]).toMatchObject({ milliseconds: 3500, missShare: 1 });
	});

	it('shows others only from five of them on, each counted once', async () => {
		const level = await publish('Five');
		const players: SessionUser[] = [];
		for (let count = 0; count < 4; count += 1) {
			players.push(await createPlayer(true));
			await submit(players[count], level, { missed: [7] });
		}
		await submit(players[0], level);
		expect(await missedOf(level)).toBeUndefined();

		await submit(await createPlayer(true), level);
		const found = await missedOf(level);
		expect(found.isFromOthers).toBe(true);
		// One of five misses it in half of their plays, three always, one never
		expect(found.notes[0].missShare).toBeCloseTo(0.7);
	});

	it('takes a player out who stops it, leaves the rankings or is deleted', async () => {
		const level = await publish('Leaving');
		for (const leave of [
			(player: SessionUser) => rankings.setHints(player.id, false),
			(player: SessionUser) => rankings.withdraw(player.id),
			(player: SessionUser) => rankings.removeAllOf(player.id)
		]) {
			const [player] = await fivePlayers(level);
			const others = await missedOf(level);
			expect(others.isFromOthers).toBe(true);
			await leave(player);
			expect(await storedResults(player)).toEqual([]);
		}
	});

	it('is below five again once one of five stops it', async () => {
		const level = await publish('Below');
		const [player] = await fivePlayers(level);

		await rankings.setHints(player.id, false);
		expect(await missedOf(level)).toBeUndefined();
		await rankings.setHints(player.id, true);
		expect(await missedOf(level)).toBeUndefined();
	});

	it('keeps what is from the own level when the maker stops it', async () => {
		const level = await publish('Keeps Own');
		await rankings.setHints(level.owner.id, true);
		await submit(level.owner, level, { missed: [7] });

		await rankings.setHints(level.owner.id, false);
		expect((await missedOf(level)).notes).toHaveLength(1);
	});

	it('does not count rejected plays', async () => {
		const level = await publish('Rejected');
		const accepted = await submit(level.owner, level, { missed: [7] });

		await rankings.removePlay({ admin, targetId: accepted.id, note: 'Robot' });
		expect(await missedOf(level)).toBeUndefined();
	});

	it('keeps to the version that was played until the new one is played enough', async () => {
		const level = await publish('Versions');
		await fivePlayers(level);
		const upload = createLevelUpload({ songName: 'Versions', noteCount: 100 });
		await levels.replace(level.owner, level.id, details('Versions'), upload);
		await rankings.runJob();
		const replaced = { ...level, ...(await currentVersion(level.id)) };
		await submit(level.owner, replaced, { missed: [3] });

		const found = await missedOf(level);
		expect(found.isFromOthers).toBe(true);
		expect(found.notes[0].milliseconds).toBe(3500);
	});

	it('is told to nobody but the maker', async () => {
		const level = await publish('Private');
		const stranger = await createUser('stranger');

		await expect(rankings.missedNotes(stranger.id, level.id)).rejects.toMatchObject({
			status: 404
		});
	});
});
