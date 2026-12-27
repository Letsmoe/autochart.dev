import { BoundQuery, Surreal } from 'surrealdb';
import { connectDatabase, type DatabaseSettings } from '#lib/server/db/client.ts';
import { prepareDatabase } from '../../server/databaseUser.js';

const root = {
	username: process.env.TEST_SURREALDB_ROOT_USERNAME || 'root',
	password: process.env.TEST_SURREALDB_ROOT_PASSWORD || 'root'
};

export const testDatabaseSettings: DatabaseSettings = {
	url: process.env.TEST_SURREALDB_URL || 'ws://127.0.0.1:18000/rpc',
	namespace: 'autochartTest',
	database: 'unset',
	username: 'app',
	password: 'a password with "quotes" and \\ in it'
};

/** With all rights, as when a backup is restored. */
export async function connectAsRoot(database?: string): Promise<Surreal> {
	const surreal = new Surreal();
	await surreal.connect(testDatabaseSettings.url, {
		namespace: testDatabaseSettings.namespace,
		database,
		authentication: root
	});
	return surreal;
}

async function removeDatabase(database: string) {
	const surreal = await connectAsRoot();
	await surreal.query(new BoundQuery(`REMOVE DATABASE ${database}`));
	await surreal.close();
}

/**
 * A fresh, empty database of its own, used with the rights the app has. Needs a running SurrealDB server, at
 * `TEST_SURREALDB_URL` if it is not the default.
 */
export async function createTestDatabase(): Promise<{
	surreal: Surreal;
	name: string;
	remove: () => Promise<void>;
}> {
	const database = `test_${crypto.randomUUID().replaceAll('-', '')}`;
	const settings = { ...testDatabaseSettings, database };
	await prepareDatabase(root, settings);
	const surreal = await connectDatabase(settings);
	const remove = async () => {
		await surreal.close();
		await removeDatabase(database);
	};
	return { surreal, name: database, remove };
}
