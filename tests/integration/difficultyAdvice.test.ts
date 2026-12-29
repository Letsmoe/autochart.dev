import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RecordId, surql, type Surreal } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { levelRecord, userRecord } from '#lib/server/levels/levelRecords.ts';
import { parseSearchFilters } from '#lib/server/levels/search.ts';
import { readAdvice, readFits, suggestLevels } from '#lib/server/rankings/difficultyAdvice.ts';
import { headsetSuggestions } from '#lib/server/rankings/headsetSuggestions.ts';
import { Rankings } from '#lib/server/rankings/rankings.ts';
import { createFileStorage } from '#lib/server/storage/blobStorage.ts';
import { consentVersion } from '#lib/shared/rankings/consent.ts';
import { createTestDatabase } from '../support/testDatabase';

let surreal: Surreal;
let remove: () => Promise<void>;
let directory: string;
let rankings: Rankings;
let now = new Date();

function newId(): string {
	return crypto.randomUUID().replaceAll('-', '').slice(0, 20);
}

async function createUser(): Promise<string> {
	const id = newId();
	const user = { name: 'Player', email: `${id}@example.org`, createdAt: now, updatedAt: now };
	await surreal.query(surql`CREATE ${userRecord(id)} CONTENT ${user}`);
	return id;
}

async function createPlayer(): Promise<string> {
	const id = await createUser();
	await rankings.agree(id, consentVersion);
	return id;
}

function levelRow(id: string, ownerId: string, title: string) {
	return {
		id: levelRecord(id),
		owner: userRecord(ownerId),
		title,
		description: '',
		tags: [],
		visibility: 'public',
		versionNumber: 1,
		archiveHash: id,
		archiveSize: 1,
		songHash: id,
		songLicence: 'own',
		songSource: '',
		songName: title,
		songAuthorName: '',
		levelAuthorName: '',
		beatsPerMinute: 120,
		durationSeconds: 120,
		environmentName: 'DefaultEnvironment',
		difficulties: [{ characteristic: 'Standard', name: 'Hard', notesPerSecond: 2 }],
		searchText: title,
		updatedAt: now,
		publishedAt: now
	};
}

function chartRow(levelId: string, ownerId: string, difficulty: string, stars: number) {
	return {
		id: new RecordId('chart', `${levelId}${difficulty}`),
		level: levelRecord(levelId),
		author: userRecord(ownerId),
		versionNumber: 1,
		archiveHash: levelId,
		characteristic: 'Standard',
		difficulty,
		stars,
		starsVersion: 1,
		noteCount: 200,
		playedSeconds: 100,
		maxScore: 100_000
	};
}

async function createLevel(ownerId: string, stars: number, title = `Song ${stars}`) {
	const id = newId();
	await surreal.query(surql`INSERT INTO level ${levelRow(id, ownerId, title)}`);
	await surreal.query(surql`INSERT INTO chart ${chartRow(id, ownerId, 'Hard', stars)}`);
	return id;
}

function playRow(userId: string, levelId: string) {
	return {
		chart: new RecordId('chart', `${levelId}Hard`),
		level: levelRecord(levelId),
		user: userRecord(userId),
		score: 90_000,
		accuracy: 0.9,
		missCount: 0,
		maxCombo: 100,
		movementHash: newId(),
		receivedAt: now
	};
}

async function playLevel(userId: string, levelId: string) {
	await surreal.query(surql`INSERT INTO play ${playRow(userId, levelId)}`);
}

const everything = parseSearchFilters(new URLSearchParams());

beforeAll(async () => {
	({ surreal, remove } = await createTestDatabase());
	await runMigrations(surreal);
	directory = await mkdtemp(join(tmpdir(), 'autochart-difficulty-'));
	rankings = new Rankings(surreal, createFileStorage(directory), () => now);
});

afterAll(async () => {
	await remove();
	await rm(directory, { recursive: true, force: true });
});

describe('suggestions from somebody’s own plays', () => {
	it('reads nothing until they are switched on, and forgets the switch with the consent', async () => {
		const stranger = await createUser();
		expect(await readAdvice(surreal, stranger, now)).toEqual({ state: 'notTakingPart' });

		const player = await createPlayer();
		expect(await readAdvice(surreal, player, now)).toEqual({ state: 'off' });
		expect((await rankings.participation(player)).allowsDifficultyAdvice).toBe(false);

		await rankings.setDifficultyAdvice(player, true);
		const asked = { state: 'on', isKnown: false, playsNeeded: 5 };
		expect(await readAdvice(surreal, player, now)).toEqual(asked);

		await rankings.withdraw(player);
		await rankings.agree(player, consentVersion);
		expect(await readAdvice(surreal, player, now)).toEqual({ state: 'off' });
	});

	it('does not switch on for somebody who does not take part', async () => {
		const stranger = await createUser();
		await rankings.setDifficultyAdvice(stranger, true);
		expect(await readAdvice(surreal, stranger, now)).toEqual({ state: 'notTakingPart' });
	});

	it('suggests steps and comfortable levels that were not played yet', async () => {
		const author = await createUser();
		const player = await createPlayer();
		await rankings.setDifficultyAdvice(player, true);
		for (let index = 0; index < 5; index++) {
			await playLevel(player, await createLevel(author, 4, `Played ${index}`));
		}
		const step = await createLevel(author, 4.5, 'Step');
		const comfortable = await createLevel(author, 3.5, 'Comfortable');
		const hard = await createLevel(author, 7, 'Hard one');
		const easy = await createLevel(author, 1, 'Easy one');
		const own = await createLevel(player, 4.5, 'Own');
		const hidden = await createLevel(author, 4.5, 'Hidden');
		await surreal.query(surql`UPDATE ${levelRecord(hidden)} SET moderation = 'hidden'`);
		const replaced = await createLevel(author, 4.5, 'Replaced');
		await surreal.query(surql`UPDATE ${levelRecord(replaced)} SET versionNumber = 2`);

		const advice = await readAdvice(surreal, player, now);
		expect(advice).toEqual({ state: 'on', isKnown: true, stars: 4 });
		const found = await suggestLevels(surreal, player, 4, everything);
		expect(found.nextSteps.map(({ level }) => level.id)).toEqual([step]);
		expect(found.comfortable.map(({ level }) => level.id)).toEqual([comfortable]);
		expect(found.nextSteps[0]).toMatchObject({ difficulty: 'Hard', stars: 4.5 });

		const filtered = parseSearchFilters(new URLSearchParams({ q: 'nothing' }));
		const none = await suggestLevels(surreal, player, 4, filtered);
		expect(none).toEqual({ nextSteps: [], comfortable: [] });

		const fits = await readFits(surreal, advice, [hard, easy, step, own]);
		expect(fits[hard]).toEqual({ 'Standard/Hard': 'hard' });
		expect(fits[easy]).toEqual({ 'Standard/Hard': 'easy' });
		expect(fits[step]).toEqual({ 'Standard/Hard': 'right' });

		const headset = await headsetSuggestions(surreal, player, 'https://example.org');
		expect(headset.suggestions.map(({ kind, level }) => [kind, level.id])).toEqual([
			['nextStep', step],
			['comfortable', comfortable]
		]);
	});

	it('tells a headset nothing while they are off', async () => {
		const player = await createPlayer();
		const headset = await headsetSuggestions(surreal, player, 'https://example.org');
		expect(headset).toEqual({ enabled: false, playsNeeded: 0, suggestions: [] });
	});
});

describe('speed with a few thousand levels and plays', () => {
	const levelCount = 3000;

	it('stays quick', { timeout: 300_000 }, async () => {
		const author = await createUser();
		const player = await createPlayer();
		await rankings.setDifficultyAdvice(player, true);
		const ids = Array.from({ length: levelCount }, newId);
		for (let start = 0; start < levelCount; start += 500) {
			const batch = ids.slice(start, start + 500);
			const levels = batch.map((id, index) => levelRow(id, author, `Many ${start + index}`));
			const charts = batch.flatMap((id, index) => {
				const stars = ((start + index) % 100) / 10;
				return [chartRow(id, author, 'Hard', stars), chartRow(id, author, 'Expert', stars + 1.5)];
			});
			await surreal.query(surql`INSERT INTO level ${levels}`);
			await surreal.query(surql`INSERT INTO chart ${charts}`);
		}
		const plays = Array.from({ length: 2000 }, (_, index) => playRow(player, ids[index]));
		await surreal.query(surql`INSERT INTO play ${plays}`);
		now = new Date();

		let started = performance.now();
		const advice = await readAdvice(surreal, player, now);
		const adviceMilliseconds = performance.now() - started;
		if (advice.state !== 'on' || !advice.isKnown) throw new Error('No skill');
		started = performance.now();
		const found = await suggestLevels(surreal, player, advice.stars, everything);
		const suggestMilliseconds = performance.now() - started;
		started = performance.now();
		await readFits(surreal, advice, ids.slice(0, 24));
		const fitMilliseconds = performance.now() - started;

		console.log({ adviceMilliseconds, suggestMilliseconds, fitMilliseconds });
		expect(found.nextSteps).toHaveLength(12);
		expect(adviceMilliseconds).toBeLessThan(3000);
		expect(suggestMilliseconds).toBeLessThan(8000);
		expect(fitMilliseconds).toBeLessThan(2000);
	});
});
