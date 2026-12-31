import type { Surreal } from 'surrealdb';
import { surql } from 'surrealdb';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { DiscordLinks } from '#lib/server/friends/discordLinks.ts';
import { Friends } from '#lib/server/friends/friends.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { createTestDatabase } from '../support/testDatabase';

const settings = { clientId: 'client', clientSecret: 'secret', url: 'https://discord.example' };
const site = { origin: 'https://levels.example.org', secret: 'a secret of the site' };
const account = { id: '80351110224678912', username: 'nelly' };

let surreal: Surreal;
let remove: () => Promise<void>;
let friends: Friends;
let links: DiscordLinks;
let requests: { address: string; init: RequestInit }[] = [];

/** Knows one code and gives out one token for it. */
const discord: typeof fetch = (input, init = {}) => {
	const address = input as string;
	requests.push({ address, init });
	if (address.endsWith('/oauth2/token')) {
		const isKnown = (init.body as URLSearchParams).get('code') === 'good';
		return Promise.resolve(
			Response.json({ access_token: 'token' }, { status: isKnown ? 200 : 400 })
		);
	}
	return Promise.resolve(Response.json({ ...account, email: 'not@kept.example' }));
};

async function createUser(id: string): Promise<string> {
	const user = { name: id, email: `${id}@example.org`, role: 'user', emailVerified: true };
	const stored = { ...user, suspended: false, createdAt: new Date(), updatedAt: new Date() };
	await surreal.query(surql`CREATE ${userRecord(id)} CONTENT ${stored}`);
	return id;
}

function stateFor(userId: string, now?: number): string {
	return new URL(links.consentAddress(userId, now)).searchParams.get('state') || '';
}

beforeAll(async () => {
	({ surreal, remove } = await createTestDatabase());
	await runMigrations(surreal);
	friends = new Friends(surreal);
	links = new DiscordLinks(surreal, friends, settings, site, discord);
});

afterAll(async () => {
	await remove();
});

it('asks only who somebody is, and shows the account to friends alone', async () => {
	const [anna, ben, carl] = [
		await createUser('anna'),
		await createUser('ben'),
		await createUser('carl')
	];
	const consent = new URL(links.consentAddress(ben));
	expect(consent.origin + consent.pathname).toBe('https://discord.example/oauth2/authorize');
	expect(consent.searchParams.get('scope')).toBe('identify');
	const returnAddress = 'https://levels.example.org/api/discord/callback';
	expect(consent.searchParams.get('redirect_uri')).toBe(returnAddress);

	requests = [];
	await links.link(ben, { code: 'good', state: stateFor(ben) });
	expect(requests.map(({ address }) => address)).toEqual([
		'https://discord.example/api/v10/oauth2/token',
		'https://discord.example/api/v10/users/@me'
	]);
	expect(await links.ownAccount(ben)).toEqual(account);
	expect(await links.accountOfFriend(anna, ben)).toBeUndefined();

	await friends.request(anna, ben);
	expect(await links.accountOfFriend(anna, ben)).toBeUndefined();
	await friends.accept(ben, anna);
	expect(await links.accountOfFriend(anna, ben)).toEqual(account);
	expect(await links.accountsOfFriends(anna)).toEqual({ [ben]: account });
	expect(await links.accountsOfFriends(carl)).toEqual({});

	await friends.block(ben, anna);
	expect(await links.accountsOfFriends(anna)).toEqual({});
	await links.unlink(ben);
	expect(await links.ownAccount(ben)).toBeUndefined();
});

it('refuses what was not started by the same user a moment ago', async () => {
	const [dora, emil] = [await createUser('dora'), await createUser('emil')];
	const refused = { status: 400 };
	const old = stateFor(dora, Date.now() - 3_600_000);
	await expect(links.link(dora, { code: 'good', state: old })).rejects.toMatchObject(refused);
	const foreign = stateFor(emil);
	await expect(links.link(dora, { code: 'good', state: foreign })).rejects.toMatchObject(refused);
	await expect(links.link(dora, { code: 'good', state: '' })).rejects.toMatchObject(refused);
	const own = stateFor(dora);
	await expect(links.link(dora, { code: 'bad', state: own })).rejects.toMatchObject({
		status: 502
	});
	expect(await links.ownAccount(dora)).toBeUndefined();
});

it('is not offered without keys', () => {
	const without = new DiscordLinks(surreal, friends, undefined, site, discord);
	expect(without.isOffered).toBe(false);
	expect(() => without.consentAddress('anna')).toThrow('cannot be linked');
});
