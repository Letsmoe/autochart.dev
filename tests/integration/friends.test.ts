import { surql, type Surreal } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { queryRows } from '#lib/server/db/client.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { Friends } from '#lib/server/friends/friends.ts';
import { Suggestions } from '#lib/server/friends/suggestions.ts';
import { levelRecord, userRecord } from '#lib/server/levels/levelRecords.ts';
import { playerRecord } from '#lib/server/rankings/rankingRecords.ts';
import { friendLimits } from '#lib/shared/friends.ts';
import { createTestDatabase } from '../support/testDatabase';

let surreal: Surreal;
let remove: () => Promise<void>;
let friends: Friends;
let suggestions: Suggestions;

async function createUser(name: string): Promise<string> {
	const id = `${name}${crypto.randomUUID().slice(0, 8)}`;
	const user = { name, email: `${id}@example.org`, role: 'user', emailVerified: true };
	const stored = { ...user, suspended: false, createdAt: new Date(), updatedAt: new Date() };
	await surreal.query(surql`CREATE ${userRecord(id)} CONTENT ${stored}`);
	return id;
}

function createUsers(...names: string[]): Promise<string[]> {
	return Promise.all(names.map(createUser));
}

async function befriend(first: string, second: string) {
	await friends.request(first, second);
	await friends.accept(second, first);
}

async function like(userId: string, levelId: string) {
	const rating = { user: userRecord(userId), level: levelRecord(levelId), rating: 1 };
	await surreal.query(surql`CREATE levelRating CONTENT ${{ ...rating, updatedAt: new Date() }}`);
}

async function giveGroove(userId: string, groove: number) {
	const player = { user: userRecord(userId), consentedAt: new Date(), consentVersion: 1, groove };
	await surreal.query(surql`CREATE ${playerRecord(userId)} CONTENT ${player}`);
}

beforeAll(async () => {
	({ surreal, remove } = await createTestDatabase());
	await runMigrations(surreal);
	friends = new Friends(surreal);
	suggestions = new Suggestions(surreal);
});

afterAll(() => remove());

describe('friend requests', () => {
	it('make friends when accepted, seen from both sides', async () => {
		const [anna, ben] = await createUsers('Anna', 'Ben');
		await friends.request(anna, ben);
		expect(await friends.relation(anna, ben)).toBe('sent');
		expect(await friends.relation(ben, anna)).toBe('received');
		expect(await friends.countReceived(ben)).toBe(1);
		await friends.accept(ben, anna);
		expect((await friends.lists(anna)).friends).toEqual([{ id: ben, name: 'Ben' }]);
		expect((await friends.lists(ben)).friends).toEqual([{ id: anna, name: 'Anna' }]);
		await friends.remove(anna, ben);
		expect(await friends.relation(ben, anna)).toBe('none');
	});

	it('make friends when both ask each other, even at once', async () => {
		const [anna, ben] = await createUsers('Anna', 'Ben');
		await Promise.all([friends.request(anna, ben), friends.request(ben, anna)]);
		expect(await friends.relation(anna, ben)).toBe('friends');
	});

	it('cannot be accepted by who has sent them or by others', async () => {
		const [anna, ben, carl] = await createUsers('Anna', 'Ben', 'Carl');
		await friends.request(anna, ben);
		await expect(friends.accept(anna, ben)).rejects.toMatchObject({ status: 404 });
		await expect(friends.accept(carl, anna)).rejects.toMatchObject({ status: 404 });
		await expect(friends.request(anna, anna)).rejects.toMatchObject({ status: 400 });
	});

	it('look open to who was refused, and do not come back by asking again', async () => {
		const [anna, ben] = await createUsers('Anna', 'Ben');
		await friends.request(anna, ben);
		await friends.refuse(ben, anna);
		expect(await friends.relation(anna, ben)).toBe('sent');
		expect(await friends.relation(ben, anna)).toBe('none');
		await friends.cancel(anna, ben);
		expect(await friends.relation(anna, ben)).toBe('none');
		await friends.request(anna, ben);
		expect(await friends.relation(anna, ben)).toBe('sent');
		expect(await friends.countReceived(ben)).toBe(0);
		await friends.request(ben, anna);
		expect(await friends.relation(anna, ben)).toBe('friends');
	});

	it('are limited in number', async () => {
		const anna = await createUser('Anna');
		const others = await createUsers(
			...Array.from({ length: friendLimits.openRequests + 1 }, (_, index) => `Other${index}`)
		);
		for (const other of others.slice(0, -1)) await friends.request(anna, other);
		await expect(friends.request(anna, others[others.length - 1])).rejects.toMatchObject({
			status: 409
		});
	});
});

describe('blocking', () => {
	it('ends a friendship and is never told', async () => {
		const [anna, ben] = await createUsers('Anna', 'Ben');
		await befriend(anna, ben);
		await friends.block(anna, ben);
		expect(await friends.relation(ben, anna)).toBe('none');
		await friends.request(ben, anna);
		expect(await friends.relation(ben, anna)).toBe('sent');
		expect((await friends.lists(anna)).received).toEqual([]);
		expect(await friends.relation(anna, ben)).toBe('blocked');
		await expect(friends.request(anna, ben)).rejects.toThrow('Unblock');
	});

	it('hides an open request and lets the blocker ask after unblocking', async () => {
		const [anna, ben] = await createUsers('Anna', 'Ben');
		await friends.request(ben, anna);
		await friends.block(anna, ben);
		expect(await friends.relation(ben, anna)).toBe('sent');
		expect(await friends.countReceived(anna)).toBe(0);
		await friends.unblock(anna, ben);
		await friends.request(anna, ben);
		expect(await friends.relation(anna, ben)).toBe('friends');
	});
});

describe('suggestions', () => {
	it('come with the strongest reason and leave out friends and blocked ones', async () => {
		const [anna, ben, carl, dora, emil] = await createUsers('Anna', 'Ben', 'Carl', 'Dora', 'Emil');
		await befriend(anna, ben);
		await befriend(ben, carl);
		await befriend(ben, emil);
		for (const level of ['levelone1', 'leveltwo2', 'levelthree']) {
			await like(anna, level);
			await like(dora, level);
		}
		expect(await suggestions.suggest(anna)).toEqual([
			{ id: dora, name: 'Dora', reason: 'You both like 3 of the same levels' },
			expect.objectContaining({ reason: 'A friend of a friend' }),
			expect.objectContaining({ reason: 'A friend of a friend' })
		]);
		await friends.block(emil, anna);
		const names = (await suggestions.suggest(anna)).map(({ name }) => name);
		expect(names).toEqual(['Dora', 'Carl']);
	});

	it('do not tell about a single level that somebody likes', async () => {
		const [anna, ben] = await createUsers('Anna', 'Ben');
		await like(anna, 'onlyone11');
		await like(ben, 'onlyone11');
		expect(await suggestions.suggest(anna)).toEqual([]);
	});

	it('find players of a similar level, unless they do not want to be found', async () => {
		const [anna, near, far] = await createUsers('Anna', 'Near', 'Far');
		await giveGroove(anna, 1000);
		await giveGroove(near, 1100);
		await giveGroove(far, 3000);
		expect(await suggestions.suggest(anna)).toEqual([
			{ id: near, name: 'Near', reason: 'Similar level of play' }
		]);
		await suggestions.setShown(near, false);
		expect(await suggestions.isShown(near)).toBe(false);
		expect(await suggestions.suggest(anna)).toEqual([]);
		await suggestions.setShown(near, true);
		expect(await suggestions.suggest(anna)).toHaveLength(1);
	});
});

describe('deleting an account', () => {
	it('removes its friendships, requests, blocks and settings', async () => {
		const [anna, ben, carl] = await createUsers('Anna', 'Ben', 'Carl');
		await befriend(anna, ben);
		await friends.request(carl, anna);
		await friends.block(anna, carl);
		await suggestions.setShown(anna, false);
		await friends.removeAllOf(anna);
		const user = userRecord(anna);
		const left = await queryRows(
			surreal,
			surql`SELECT id FROM friendship, playerBlock, suggestionOptOut WHERE requester = ${user}
				OR addressee = ${user} OR blocker = ${user} OR blocked = ${user} OR user = ${user}`
		);
		expect(left).toEqual([]);
	});
});
