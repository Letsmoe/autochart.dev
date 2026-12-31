import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BoundQuery, surql, type Surreal } from 'surrealdb';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryRows } from '#lib/server/db/client.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { migrations } from '#lib/server/db/migrations/index.ts';
import { LevelService } from '#lib/server/levels/levelService.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { Rankings } from '#lib/server/rankings/rankings.ts';
import { createFileStorage, type BlobStorage } from '#lib/server/storage/blobStorage.ts';
import { Staydown } from '#lib/server/takedowns/staydown.ts';
import { createLevelUpload, ownSong } from '../support/levelFixture';
import { createTestDatabase } from '../support/testDatabase';

const tables = ['user', 'level', 'song', 'levelVersion', 'levelComment', 'songTerm'];
let surreal: Surreal;
let remove: () => Promise<void>;
let directory: string;
let storage: BlobStorage;

/** Publishing fills these in, but they are newer than the database of the test. */
const newerFields = ['usedSabers', 'usedStages', 'usedShapes', 'usedPatterns'];

const author: SessionUser = {
	id: 'oldauthor',
	name: 'Old author',
	email: 'old@example.org',
	role: 'user',
	emailVerified: true,
	suspended: false
};

async function applyMigrationsBefore(name: string, database: Surreal) {
	await database.query(
		new BoundQuery(`
			DEFINE TABLE schemaMigration SCHEMAFULL PERMISSIONS NONE;
			DEFINE FIELD name ON schemaMigration TYPE string;
			DEFINE FIELD appliedAt ON schemaMigration TYPE datetime;
		`)
	);
	for (const earlier of migrations.filter((migration) => migration.name < name)) {
		await database.query(new BoundQuery(earlier.statements));
		const applied = { name: earlier.name, appliedAt: new Date() };
		await database.query(surql`CREATE schemaMigration CONTENT ${applied}`);
	}
}

async function defineNewerFields() {
	for (const field of newerFields) {
		await surreal.query(new BoundQuery(`DEFINE FIELD ${field} ON level TYPE none | array<string>`));
	}
}

async function removeNewerFields() {
	await surreal.query(new BoundQuery(`UPDATE level UNSET ${newerFields.join(', ')}`));
	for (const field of newerFields) {
		await surreal.query(new BoundQuery(`REMOVE FIELD ${field} ON level`));
	}
}

async function contentOf(table: string): Promise<string> {
	const rows = await queryRows(surreal, new BoundQuery(`SELECT * FROM ${table} ORDER BY id`));
	return JSON.stringify(rows);
}

function readAll(): Promise<string[]> {
	return Promise.all(tables.map(contentOf));
}

beforeAll(async () => {
	({ surreal, remove } = await createTestDatabase());
	await applyMigrationsBefore('0015', surreal);
	directory = await mkdtemp(join(tmpdir(), 'autochart-migration-'));
	storage = createFileStorage(directory);
	const { id, ...fields } = author;
	const dates = { createdAt: new Date(), updatedAt: new Date() };
	await surreal.query(surql`CREATE ${userRecord(id)} CONTENT ${{ ...fields, ...dates }}`);
	const levels = new LevelService(surreal, storage, new Staydown(surreal, () => new Date()));
	const details = { title: 'Old level', description: '', tags: [], ...ownSong };
	await defineNewerFields();
	await levels.publish(
		author,
		{ ...details, visibility: 'public' },
		createLevelUpload({ songName: 'Old level' })
	);
	await removeNewerFields();
});

afterAll(async () => {
	await remove();
	await rm(directory, { recursive: true });
});

it('keeps what a used database holds, and rates the levels that were there', async () => {
	const known = await readAll();
	const applied = await runMigrations(surreal);
	expect(applied).toEqual([
		'0015_rankings',
		'0016_friends',
		'0017_activity',
		'0018_ranking_numbers',
		'0019_movement_training',
		'0020_bulk_uploads',
		'0021_remix',
		'0022_fix_it_hints',
		'0023_weekly_challenges',
		'0024_shared_editing',
		'0025_playlists',
		'0026_following',
		'0030_open_levels',
		'0031_patterns',
		'0032_badges',
		'0033_difficulty_advice',
		'0035_level_versions',
		'0036_your_progress',
		'0038_score_links',
		'0039_stages',
		'0040_team_messages',
		'0041_nearest_play',
		'0042_level_uses',
		'0043_discord',
		'0044_headset_copies'
	]);
	expect(await readAll()).toEqual(known);

	const rankings = new Rankings(surreal, storage, () => new Date());
	await rankings.runJob();
	const stars = await queryRows<number>(surreal, surql`SELECT VALUE stars FROM chart`);
	expect(stars).toHaveLength(1);
	expect(stars[0]).toBeGreaterThan(0);
	expect(await runMigrations(surreal)).toEqual([]);
});

it('gives players who take part already the new numbers', async () => {
	const other = await createTestDatabase();
	await applyMigrationsBefore('0018', other.surreal);
	const player = { user: userRecord(author.id), consentedAt: new Date(), consentVersion: 1 };
	await other.surreal.query(surql`CREATE rankingPlayer CONTENT ${{ ...player, groove: 12 }}`);
	await runMigrations(other.surreal);
	const [migrated] = await queryRows(other.surreal, surql`SELECT * FROM rankingPlayer`);
	await other.remove();
	expect(migrated).toMatchObject({ groove: 12, playCount: 0, averageAccuracy: 0, pastPlaces: [] });
});
