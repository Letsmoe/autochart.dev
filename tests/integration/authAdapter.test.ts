import { testAdapter } from '@better-auth/test-utils/adapter';
import {
	authFlowTestSuite,
	caseInsensitiveTestSuite,
	joinsTestSuite,
	normalTestSuite,
	transactionsTestSuite
} from '@better-auth/test-utils/adapter';
import { getAuthTables } from 'better-auth/db';
import { BoundQuery, type Surreal } from 'surrealdb';
import { surrealAdapter } from '#lib/server/auth/adapter.ts';
import { safeIdentifier } from '#lib/server/db/client.ts';
import { createTestDatabase } from '../support/testDatabase';

const { surreal, remove } = await createTestDatabase();

/** The suites invent their own fields and models, so the tables here have no fixed fields. */
async function defineTables(database: Surreal, tables: ReturnType<typeof getAuthTables>) {
	for (const table of Object.values(tables)) {
		const name = safeIdentifier(table.modelName);
		await database.query(new BoundQuery(`DEFINE TABLE IF NOT EXISTS ${name} SCHEMALESS`));
	}
}

const { execute } = await testAdapter({
	adapter: () => surrealAdapter(surreal),
	runMigrations: (options) => defineTables(surreal, getAuthTables(options)),
	tests: [
		normalTestSuite(),
		transactionsTestSuite(),
		authFlowTestSuite(),
		joinsTestSuite(),
		caseInsensitiveTestSuite()
	],
	onFinish: remove
});

execute();
