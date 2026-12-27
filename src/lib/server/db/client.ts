/** Connecting to SurrealDB and running bound queries. */
import { Surreal, type BoundQuery } from 'surrealdb';

export { safeIdentifier } from '../../../../server/databaseUser.js';

export interface DatabaseSettings {
	url: string;
	namespace: string;
	database: string;
	username: string;
	password: string;
}

/** A connection or a transaction. Only bound queries are accepted, so values never enter the text. */
export interface Queryable {
	query<Results extends unknown[]>(query: BoundQuery<Results>): PromiseLike<unknown>;
}

const conflictAttempts = 8;

/** Signs in as a user of this one database, see `server/prepareDatabase.js`. */
export async function connectDatabase(settings: DatabaseSettings): Promise<Surreal> {
	const { url, namespace, database, username, password } = settings;
	const surreal = new Surreal();
	await surreal.connect(url, {
		namespace,
		database,
		authentication: { namespace, database, username, password }
	});
	return surreal;
}

export async function queryRows<Row>(database: Queryable, query: BoundQuery): Promise<Row[]> {
	const results = (await database.query(query)) as Row[][];
	return results[0];
}

/** Like `queryRows`, only the first statement's result counts. */
export async function queryFirst<Row>(
	database: Queryable,
	query: BoundQuery
): Promise<Row | undefined> {
	const rows = await queryRows<Row>(database, query);
	return rows[0];
}

function isConflict(error: unknown): boolean {
	return error instanceof Error && /conflict|can be retried/i.test(error.message);
}

/** Repeats a write that lost against a concurrent one. */
export async function retryOnConflict<Result>(operation: () => Promise<Result>): Promise<Result> {
	for (let attempt = 1; attempt < conflictAttempts; attempt += 1) {
		try {
			return await operation();
		} catch (error) {
			if (!isConflict(error)) throw error;
		}
	}
	return operation();
}
