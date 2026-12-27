/**
 * Maps Better Auth's database operations to SurrealDB. Record IDs and datetimes are returned as strings and
 * `Date`s; updates and deletes that lose against a concurrent write are repeated.
 */
import {
	createAdapterFactory,
	type CustomAdapter,
	type DBAdapterInstance
} from 'better-auth/adapters';
import { BoundQuery, DateTime, RecordId, surql, Table, type Surreal } from 'surrealdb';
import {
	queryRows,
	retryOnConflict,
	safeIdentifier,
	type Queryable
} from '#lib/server/db/client.ts';
import { whereClause } from './whereClause';

type Row = Record<string, unknown>;

function toPlainValue(value: unknown): unknown {
	if (value instanceof RecordId) return String(value.id);
	if (value instanceof DateTime) return value.toDate();
	return value;
}

function toPlainRow<Shape>(row: Row): Shape {
	const entries = Object.entries(row).map(([key, value]) => [key, toPlainValue(value)]);
	return Object.fromEntries(entries) as Shape;
}

/** NULL stays NULL, a field that is left out stays unset. */
function toStoredData(data: Row): Row {
	const entries = Object.entries(data).filter(
		([key, value]) => key !== 'id' && value !== undefined
	);
	return Object.fromEntries(entries);
}

async function rows<Shape>(database: Queryable, query: BoundQuery): Promise<Shape[]> {
	const found = await queryRows<Row>(database, query);
	return found.map((row) => toPlainRow<Shape>(row));
}

function firstMatchingIds(table: string, where: Parameters<typeof whereClause>[1]): BoundQuery {
	return new BoundQuery('(SELECT VALUE id FROM ')
		.append(surql`${new Table(table)}`)
		.append(whereClause(table, where))
		.append(new BoundQuery(' LIMIT 1)'));
}

function assignments(increment: Record<string, number>, set: Row): BoundQuery {
	const query = new BoundQuery(' SET ');
	const parts = [
		...Object.entries(increment).map(([field, delta]) =>
			new BoundQuery(`${safeIdentifier(field)} += `).append(surql`${delta}`)
		),
		...Object.entries(set).map(([field, value]) =>
			new BoundQuery(`${safeIdentifier(field)} = `).append(surql`${value}`)
		)
	];
	for (const [index, part] of parts.entries()) {
		if (index > 0) query.append(new BoundQuery(', '));
		query.append(part);
	}
	return query;
}

function createMethods(database: Queryable): CustomAdapter {
	return {
		async create({ model, data }) {
			const row: Row = data;
			const record = new RecordId(model, String(row.id));
			const content = toStoredData(row);
			const created = await rows(database, surql`CREATE ${record} CONTENT ${content}`);
			return created[0] as typeof data;
		},
		async findOne<Shape>({ model, where }: Parameters<CustomAdapter['findOne']>[0]) {
			const query = surql`SELECT * FROM ${new Table(model)}`
				.append(whereClause(model, where))
				.append(new BoundQuery(' LIMIT 1'));
			const found = await rows<Shape>(database, query);
			if (found.length === 0) return null;
			return found[0];
		},
		async findMany<Shape>({
			model,
			where = [],
			limit,
			offset,
			sortBy
		}: Parameters<CustomAdapter['findMany']>[0]) {
			const query = surql`SELECT * FROM ${new Table(model)}`.append(whereClause(model, where));
			if (sortBy) {
				const direction = safeIdentifier(sortBy.direction).toUpperCase();
				query.append(new BoundQuery(` ORDER BY ${safeIdentifier(sortBy.field)} ${direction}`));
			}
			query.append(surql` LIMIT ${limit}`);
			if (offset) query.append(surql` START ${offset}`);
			return rows<Shape>(database, query);
		},
		async count({ model, where = [] }) {
			const query = surql`SELECT count() AS total FROM ${new Table(model)}`
				.append(whereClause(model, where))
				.append(new BoundQuery(' GROUP ALL'));
			const found = await queryRows<{ total: number }>(database, query);
			if (found.length === 0) return 0;
			return found[0].total;
		},
		async update<Shape>({ model, where, update }: Parameters<CustomAdapter['update']>[0]) {
			const changes = toStoredData(update as Row);
			const query = new BoundQuery('UPDATE ')
				.append(firstMatchingIds(model, where))
				.append(surql` MERGE ${changes} RETURN AFTER`);
			const updated = await retryOnConflict(() => rows<Shape>(database, query));
			if (updated.length === 0) return null;
			return updated[0];
		},
		async updateMany({ model, where, update }) {
			const query = surql`UPDATE ${new Table(model)} MERGE ${toStoredData(update as Row)}`
				.append(whereClause(model, where))
				.append(new BoundQuery(' RETURN AFTER'));
			const updated = await retryOnConflict(() => rows(database, query));
			return updated.length;
		},
		async delete({ model, where }) {
			const query = new BoundQuery('DELETE ').append(firstMatchingIds(model, where));
			await retryOnConflict(() => rows(database, query));
		},
		async deleteMany({ model, where }) {
			const query = surql`DELETE ${new Table(model)}`
				.append(whereClause(model, where))
				.append(new BoundQuery(' RETURN BEFORE'));
			const deleted = await retryOnConflict(() => rows(database, query));
			return deleted.length;
		},
		async consumeOne<Shape>({
			model,
			where
		}: {
			model: string;
			where: Parameters<typeof whereClause>[1];
		}) {
			const query = new BoundQuery('DELETE ')
				.append(firstMatchingIds(model, where))
				.append(new BoundQuery(' RETURN BEFORE'));
			const deleted = await retryOnConflict(() => rows<Shape>(database, query));
			if (deleted.length === 0) return null;
			return deleted[0];
		},
		async incrementOne<Shape>({
			model,
			where,
			increment,
			set = {}
		}: Parameters<NonNullable<CustomAdapter['incrementOne']>>[0]) {
			// The condition is repeated so that it also holds for the row as it is being changed.
			const query = new BoundQuery('UPDATE ')
				.append(firstMatchingIds(model, where))
				.append(assignments(increment, set))
				.append(whereClause(model, where))
				.append(new BoundQuery(' RETURN AFTER'));
			const updated = await retryOnConflict(() => rows<Shape>(database, query));
			if (updated.length === 0) return null;
			return updated[0];
		}
	};
}

function buildFactory(database: Queryable, transaction?: TransactionRunner): DBAdapterInstance {
	return createAdapterFactory({
		config: {
			adapterId: 'surrealdb',
			adapterName: 'SurrealDB adapter',
			supportsJSON: true,
			supportsDates: true,
			supportsBooleans: true,
			supportsArrays: true,
			supportsNumericIds: false,
			transaction: transaction || false
		},
		adapter: () => createMethods(database)
	});
}

type TransactionRunner = Exclude<
	Parameters<typeof createAdapterFactory>[0]['config']['transaction'],
	boolean | undefined
>;

/** Better Auth's database adapter. Every transaction gets an adapter of its own. */
export function surrealAdapter(surreal: Surreal): DBAdapterInstance {
	return (options) => {
		const runInTransaction: TransactionRunner = async (callback) => {
			const transaction = await surreal.beginTransaction();
			try {
				const result = await callback(buildFactory(transaction)(options));
				await transaction.commit();
				return result;
			} catch (error) {
				await transaction.cancel();
				throw error;
			}
		};
		return buildFactory(surreal, runInTransaction)(options);
	};
}
