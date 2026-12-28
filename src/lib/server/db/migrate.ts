import { BoundQuery, surql, type Surreal } from 'surrealdb';
import { queryRows, retryOnConflict } from './client';
import { migrations, type Migration } from './migrations';

async function commitMigration(surreal: Surreal, migration: Migration) {
	const transaction = await surreal.beginTransaction();
	try {
		await transaction.query(new BoundQuery(migration.statements));
		await transaction.query(
			surql`CREATE schemaMigration SET name = ${migration.name}, appliedAt = time::now()`
		);
		await transaction.commit();
	} catch (error) {
		// A transaction that failed to commit is already gone, which must not hide why
		await transaction.cancel().catch(() => {});
		throw error;
	}
}

/** Tries again on a conflict, since `MIGRATE EXISTING ROWS` goes on in the background after its migration. */
async function applyMigration(surreal: Surreal, migration: Migration) {
	try {
		await retryOnConflict(() => commitMigration(surreal, migration));
	} catch (error) {
		throw new Error(`Migration ${migration.name} failed`, { cause: error });
	}
}

/** Applies what is missing, in order, and returns the names of what it applied. */
export async function runMigrations(surreal: Surreal): Promise<string[]> {
	await surreal.query(
		new BoundQuery(`
			DEFINE TABLE IF NOT EXISTS schemaMigration SCHEMAFULL PERMISSIONS NONE;
			DEFINE FIELD IF NOT EXISTS name ON schemaMigration TYPE string;
			DEFINE FIELD IF NOT EXISTS appliedAt ON schemaMigration TYPE datetime;
			DEFINE INDEX IF NOT EXISTS schemaMigrationName ON schemaMigration FIELDS name UNIQUE;
		`)
	);
	const applied = await queryRows<string>(surreal, surql`SELECT VALUE name FROM schemaMigration`);
	const pending = migrations.filter((migration) => !applied.includes(migration.name));
	for (const migration of pending) {
		await applyMigration(surreal, migration);
	}
	return pending.map((migration) => migration.name);
}
