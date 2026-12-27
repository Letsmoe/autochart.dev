import type { RecordId } from 'surrealdb';

/** The id of a record without its table. */
export function idOf({ id, table }: RecordId): string {
	if (typeof id !== 'string') throw new Error(`A record of ${table.name} has no text as its id`);
	return id;
}
