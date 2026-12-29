import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { surql, type Surreal } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readLevel } from '#lib/level/index.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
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

const minute = 60_000;
let now = Date.now();
let surreal: Surreal;
let remove: () => Promise<void>;
let directory: string;
let storage: BlobStorage;
let rankings: Rankings;
let chart: { id: string; levelHash: string; objects: ChartObject[] };
let seed = 0;

async function createUser(name: string): Promise<SessionUser> {
	const id = `${name}${crypto.randomUUID().slice(0, 8)}`;
	const email = `${id}@example.org`;
	const user = { name, email, role: 'user', emailVerified: true, suspended: false };
	const stored = { ...user, createdAt: new Date(), updatedAt: new Date() };
	await surreal.query(surql`CREATE ${userRecord(id)} CONTENT ${stored}`);
	return { id, ...user };
}

async function createPlayer(name: string): Promise<SessionUser> {
	const player = await createUser(name);
	await rankings.agree(player.id, consentVersion);
	return player;
}

async function submit(player: SessionUser, options: PlayOptions = {}) {
	const [ticket] = await rankings.openTickets(player.id, 'headset');
	now += 5 * minute;
	seed++;
	const head = { ticket, levelHash: chart.levelHash, difficulty: 'Expert' };
	const recording = recordedPlay(chart.objects, head, { seed, ...options });
	return rankings.submit(player.id, recordingFile(recording));
}

function storedHands(player: SessionUser): Promise<unknown[]> {
	return queryRows(
		surreal,
		surql`SELECT VALUE handResults FROM play WHERE user = ${userRecord(player.id)}
			AND handResults != NONE`
	);
}

beforeAll(async () => {
	({ surreal, remove } = await createTestDatabase());
	await runMigrations(surreal);
	directory = await mkdtemp(join(tmpdir(), 'autochart-progress-'));
	storage = createFileStorage(directory);
	rankings = new Rankings(surreal, storage, () => new Date(now));
	const levels = new LevelService(surreal, storage, new Staydown(surreal, () => new Date()));
	const author = await createUser('author');
	const visibility = 'public' as const;
	const details = { title: 'Progress', description: '', tags: [], visibility, ...ownSong };
	const upload = createLevelUpload({ songName: 'Progress', noteCount: 120 });
	const id = await levels.publish(author, details, upload);
	await rankings.runJob();
	const level = await queryFirst<{ archiveHash: string }>(
		surreal,
		surql`SELECT archiveHash FROM ${levelRecord(id)}`
	);
	const levelHash = String(level?.archiveHash);
	const { difficulties, info } = await readLevel((await storage.get(levelHash)) as Uint8Array);
	chart = { id, levelHash, objects: chartObjects(difficulties[0], info.beatsPerMinute) };
});

afterAll(async () => {
	await remove();
	await rm(directory, { recursive: true });
});

describe('the progress of a player', () => {
	it('keeps nothing of the hands and shows nothing until it is allowed', async () => {
		const player = await createPlayer('quiet');
		await submit(player);
		expect(await storedHands(player)).toEqual([]);
		expect(await rankings.progressOf(player.id, '3months')).toBeUndefined();
		expect(await rankings.participation(player.id)).toMatchObject({ allowsProgress: false });
	});

	it('keeps small numbers per hand from then on', async () => {
		const player = await createPlayer('keen');
		await submit(player);
		await rankings.setProgress(player.id, true);
		await submit(player, { missed: [0, 2, 4] });
		const [stored, ...others] = await storedHands(player);
		expect(others).toEqual([]);
		expect(Object.keys(stored as object).sort()).toEqual([
			'leftAccuracy',
			'leftNotes',
			'rightAccuracy',
			'rightNotes'
		]);
		expect(stored).toMatchObject({ leftNotes: 60, rightNotes: 60 });
		const { leftAccuracy, rightAccuracy } = stored as Record<string, number>;
		expect(leftAccuracy).toBeLessThan(rightAccuracy);

		const report = await rankings.progressOf(player.id, '3months');
		expect(report?.playCount).toBe(2);
		expect(report?.weeks.at(-1)).toMatchObject({ playCount: 2, leftAccuracy });
		expect(report?.weeks.at(-1)?.stars).toBeGreaterThan(0);
		expect(report?.weeks.at(-1)?.notesPerSecond).toBeCloseTo(2, 0);
	});

	it('gives nobody else any of it', async () => {
		const player = await createPlayer('private');
		await rankings.setProgress(player.id, true);
		await submit(player);
		const other = await createPlayer('curious');
		expect(await rankings.progressOf(other.id, 'all')).toBeUndefined();
		await rankings.setProgress(other.id, true);
		expect(await rankings.progressOf(other.id, 'all')).toEqual({
			playCount: 0,
			weeks: [],
			improvements: []
		});

		const request = { scope: 'everyone' as const, page: 0, viewerId: other.id };
		const shown = JSON.stringify([
			await rankings.boards.chartBoard(chart.id, 'Standard', 'Expert', request),
			await rankings.boards.standingOf(player.id)
		]);
		expect(shown).toContain('private');
		expect(shown).not.toMatch(/handResults|leftAccuracy|progressAllowedAt/);
	});

	it('deletes the numbers of the hands when the player stops it, and only theirs', async () => {
		const player = await createPlayer('stopping');
		const staying = await createPlayer('staying');
		for (const each of [player, staying]) {
			await rankings.setProgress(each.id, true);
			await submit(each);
		}
		await rankings.setProgress(player.id, false);
		expect(await storedHands(player)).toEqual([]);
		expect(await storedHands(staying)).toHaveLength(1);
		expect(await rankings.progressOf(player.id, 'all')).toBeUndefined();
	});

	it.each([
		['leaving the rankings', (id: string) => rankings.withdraw(id)],
		['deleting the account', (id: string) => rankings.removeAllOf(id)]
	])('is gone after %s', async (_, leave) => {
		const player = await createPlayer('leaving');
		await rankings.setProgress(player.id, true);
		await submit(player);
		await leave(player.id);
		expect(await storedHands(player)).toEqual([]);
		await rankings.agree(player.id, consentVersion);
		expect(await rankings.participation(player.id)).toMatchObject({ allowsProgress: false });
	});

	it('cannot be allowed without taking part', async () => {
		const visitor = await createUser('visitor');
		await rankings.setProgress(visitor.id, true);
		expect(await rankings.progressOf(visitor.id, 'all')).toBeUndefined();
		expect(await rankings.participation(visitor.id)).toMatchObject({ hasAgreed: false });
	});
});
