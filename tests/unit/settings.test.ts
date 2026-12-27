import { expect, it } from 'vitest';
import { readSettings } from '#lib/server/settings.ts';
import { variables } from '../../src/env.ts';

const environment: Record<string, string | undefined> = {
	ORIGIN: 'https://levels.example.org/',
	BETTER_AUTH_SECRET: 'test-secret-that-is-long-enough-for-the-check',
	SURREALDB_URL: 'unused',
	SURREALDB_NAMESPACE: 'unused',
	SURREALDB_DATABASE: 'unused',
	SURREALDB_USERNAME: 'unused',
	SURREALDB_PASSWORD: 'unused',
	SMTP_HOST: 'unused',
	MAIL_FROM: 'unused'
};

it('reads only declared variables, as the server does not get any others', () => {
	const read = new Set<string>();
	const watched = new Proxy(environment, {
		get(target, name: string) {
			read.add(name);
			return target[name];
		}
	});
	readSettings(watched);
	// Added by `startServices` itself
	read.delete('NODE_ENV');

	expect(read.size).toBeGreaterThan(20);
	expect([...read].filter((name) => !(name in variables))).toEqual([]);
});

it('offers basic light shows only when that is switched on', () => {
	expect(readSettings(environment).offersBasicShows).toBe(false);
	expect(readSettings({ ...environment, BASIC_SHOWS: 'true' }).offersBasicShows).toBe(true);
});
