import { gunzipSync } from 'node:zlib';
import { BoundQuery } from 'surrealdb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { migrations } from '#lib/server/db/migrations/index.ts';
import {
	backupName,
	exportDatabase,
	storeBackup,
	untilNight
} from '../../server/databaseBackup.js';
import { startFakeBucket } from '../support/fakeBucket';
import { connectAsRoot, createTestDatabase, testDatabaseSettings } from '../support/testDatabase';

type TestDatabase = Awaited<ReturnType<typeof createTestDatabase>>;

describe('the backup of the database', () => {
	let original: TestDatabase;
	let restored: TestDatabase;
	let bucket: Awaited<ReturnType<typeof startFakeBucket>>;

	beforeEach(async () => {
		[original, restored, bucket] = await Promise.all([
			createTestDatabase(),
			createTestDatabase(),
			startFakeBucket()
		]);
	});
	afterEach(() => Promise.all([original.remove(), restored.remove(), bucket.stop()]));

	const target = () => ({
		endpoint: bucket.endpoint,
		bucket: 'backups',
		accessKeyId: 'key',
		secretAccessKey: 'secret'
	});

	it('brings schema and records back when it is restored', async () => {
		await runMigrations(original.surreal);
		await original.surreal.query(
			new BoundQuery('CREATE sample:one SET text = \'It’s "quoted" 🎵\'')
		);
		const content = await exportDatabase({ ...testDatabaseSettings, database: original.name });
		await storeBackup(target(), 'backup.surql.gz', content);

		const stored = bucket.files.get('/backups/backup.surql.gz');
		const root = await connectAsRoot(restored.name);
		await root.import(gunzipSync(stored ?? new Uint8Array()).toString());
		await root.close();

		const everything = new BoundQuery<[unknown[], unknown[], object]>(
			'SELECT * FROM sample; SELECT * FROM schemaMigration; INFO FOR DB'
		);
		const before = await original.surreal.query(everything);
		expect(before[0]).toHaveLength(1);
		expect(before[1]).toHaveLength(migrations.length);
		expect(await restored.surreal.query(everything)).toEqual(before);
	});

	it('fails when the bucket refuses it', async () => {
		bucket.failWith(403);

		await expect(storeBackup(target(), 'backup', new Uint8Array(1))).rejects.toThrow('403');
	});

	it.each([
		['2026-12-31T02:59:00Z', 1],
		['2026-12-31T03:00:00Z', 24 * 60],
		['2026-12-31T15:00:00Z', 12 * 60]
	])('waits from %s for the next night, %i minutes', (now, minutes) => {
		expect(untilNight(new Date(now))).toBe(minutes * 60_000);
	});

	it('is named after its time', () => {
		expect(backupName(new Date('2027-01-02T03:04:05Z'))).toBe(
			'database-2027-01-02T03-04-05.000Z.surql.gz'
		);
	});
});
