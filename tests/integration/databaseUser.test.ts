import { BoundQuery, type Surreal } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase } from '../support/testDatabase';

let surreal: Surreal;
let remove: () => Promise<void>;

beforeAll(async () => {
	({ surreal, remove } = await createTestDatabase());
});

afterAll(() => remove());

describe("the app's database user", () => {
	it.each([
		'INFO FOR ROOT',
		'DEFINE NAMESPACE another',
		'DEFINE DATABASE another',
		'DEFINE USER another ON DATABASE PASSWORD "another" ROLES OWNER'
	])('may not run %s', async (statement) => {
		await expect(surreal.query(new BoundQuery(statement))).rejects.toThrow(/permission/i);
	});

	it('may change the schema of its own database', async () => {
		await expect(surreal.query(new BoundQuery('DEFINE TABLE sample'))).resolves.toBeDefined();
	});
});
