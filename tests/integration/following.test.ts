import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { surql, type Surreal } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryRows } from '#lib/server/db/client.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { Follows } from '#lib/server/following/follows.ts';
import { Notifications } from '#lib/server/following/notifications.ts';
import { Friends } from '#lib/server/friends/friends.ts';
import type { LevelDetails } from '#lib/server/levels/levelInput.ts';
import { levelRecord, userRecord } from '#lib/server/levels/levelRecords.ts';
import { LevelService } from '#lib/server/levels/levelService.ts';
import { removeOldRecords } from '#lib/server/retention.ts';
import { createFileStorage } from '#lib/server/storage/blobStorage.ts';
import { Staydown } from '#lib/server/takedowns/staydown.ts';
import { createLevelUpload } from '../support/levelFixture';
import { createTestDatabase } from '../support/testDatabase';

const day = 86_400_000;

let surreal: Surreal;
let remove: () => Promise<void>;
let directory: string;
let levels: LevelService;
let follows: Follows;
let notifications: Notifications;
let friends: Friends;
let now = new Date('2030-01-07T12:00:00Z');

function passDays(days: number) {
	now = new Date(now.getTime() + days * day);
}

async function createUser(name: string): Promise<SessionUser> {
	const id = `${name}${crypto.randomUUID().slice(0, 8)}`;
	const user = { name, email: `${id}@example.org`, role: 'user', emailVerified: true };
	const stored = { ...user, suspended: false, createdAt: new Date(), updatedAt: new Date() };
	await surreal.query(surql`CREATE ${userRecord(id)} CONTENT ${stored}`);
	return { ...user, id, suspended: false };
}

function details(title: string, visibility: LevelDetails['visibility'] = 'public'): LevelDetails {
	return {
		title,
		description: '',
		tags: [],
		visibility,
		songLicence: 'own',
		songSource: ''
	};
}

function publish(mapper: SessionUser, title: string, visibility?: LevelDetails['visibility']) {
	return levels.publish(mapper, details(title, visibility), createLevelUpload());
}

/** A mapper and somebody who follows them. */
async function createPair() {
	const mapper = await createUser('Mapper');
	const follower = await createUser('Follower');
	await follows.follow(follower.id, mapper.id);
	return { mapper, follower };
}

async function titlesFor(userId: string): Promise<string[][]> {
	const entries = await notifications.list(userId);
	return entries.map((entry) => entry.levels.map((level) => level.title).sort());
}

async function setLevel(levelId: string, changes: object) {
	await surreal.query(surql`UPDATE ${levelRecord(levelId)} MERGE ${changes}`);
}

async function setSuspended(userId: string, suspended: boolean) {
	await surreal.query(surql`UPDATE ${userRecord(userId)} SET suspended = ${suspended}`);
}

function storedFor(userId: string) {
	return queryRows(
		surreal,
		surql`SELECT VALUE id FROM notification
			WHERE user = ${userRecord(userId)} OR actor = ${userRecord(userId)}`
	);
}

beforeAll(async () => {
	({ surreal, remove } = await createTestDatabase());
	await runMigrations(surreal);
	directory = await mkdtemp(join(tmpdir(), 'autochart-following-'));
	follows = new Follows(surreal);
	friends = new Friends(surreal);
	notifications = new Notifications(surreal, () => new Date(now));
	const staydown = new Staydown(surreal, () => new Date());
	levels = new LevelService(
		surreal,
		createFileStorage(directory),
		staydown,
		(id) => notifications.removeLevel(id),
		{ onFirstPublished: (id) => notifications.announceLevel(id) }
	);
});

afterAll(async () => {
	await remove();
	await rm(directory, { recursive: true, force: true });
});

describe('follows', () => {
	it('count followers, list whom one follows and can be ended', async () => {
		const { mapper, follower } = await createPair();
		await follows.follow(follower.id, mapper.id);
		await publish(mapper, 'Listed');
		await publish(mapper, 'Draft', 'draft');
		expect(await follows.state(mapper.id, follower.id)).toEqual({
			isFollowed: true,
			followerCount: 1
		});
		expect(await follows.state(mapper.id, undefined)).toEqual({
			isFollowed: false,
			followerCount: 1
		});
		const followed = await follows.list(follower.id);
		expect(followed).toMatchObject([{ id: mapper.id, name: 'Mapper', levelCount: 1 }]);
		expect(followed[0].newestLevels.map((level) => level.title)).toEqual(['Listed']);
		expect(await follows.list(mapper.id)).toEqual([]);
		await follows.unfollow(follower.id, mapper.id);
		expect((await follows.state(mapper.id, follower.id)).followerCount).toBe(0);
	});

	it('are refused for oneself, suspended and blocked players', async () => {
		const [anna, ben] = [await createUser('Anna'), await createUser('Ben')];
		await expect(follows.follow(anna.id, anna.id)).rejects.toMatchObject({ status: 400 });
		await friends.block(anna.id, ben.id);
		await expect(follows.follow(anna.id, ben.id)).rejects.toMatchObject({ status: 409 });
		await setSuspended(ben.id, true);
		await expect(follows.follow(anna.id, ben.id)).rejects.toMatchObject({ status: 404 });
	});
});

describe('notifications about new levels', () => {
	it('come once per public level, not for updates or hidden ones', async () => {
		const { mapper, follower } = await createPair();
		await publish(mapper, 'Draft', 'draft');
		await publish(mapper, 'By link', 'unlisted');
		expect(await notifications.unreadCount(follower.id)).toBe(0);

		const id = await publish(mapper, 'Public');
		expect(await titlesFor(follower.id)).toEqual([['Public']]);
		expect(await notifications.unreadCount(follower.id)).toBe(1);
		await notifications.markRead(follower.id);

		await levels.changeDetails(mapper, id, details('Public', 'draft'));
		await levels.changeDetails(mapper, id, details('Public'));
		await levels.replace(mapper, id, details('Public'), createLevelUpload());
		expect(await notifications.unreadCount(follower.id)).toBe(0);
		expect(await storedFor(follower.id)).toHaveLength(1);
	});

	it('come when a level is made public later', async () => {
		const { mapper, follower } = await createPair();
		const id = await publish(mapper, 'Later', 'draft');
		await levels.changeDetails(mapper, id, details('Later'));
		expect(await titlesFor(follower.id)).toEqual([['Later']]);
	});

	it('group many levels of a mapper, until read or a day old', async () => {
		const { mapper, follower } = await createPair();
		await Promise.all([publish(mapper, 'One'), publish(mapper, 'Two')]);
		await publish(mapper, 'Three');
		expect(await notifications.unreadCount(follower.id)).toBe(1);
		const [entry] = await notifications.list(follower.id);
		expect(entry).toMatchObject({ levelCount: 3, isRead: false, actor: { id: mapper.id } });

		await notifications.markRead(follower.id, entry.id);
		passDays(1 / 24);
		await publish(mapper, 'Four');
		expect(await titlesFor(follower.id)).toEqual([['Four'], ['One', 'Three', 'Two']]);

		passDays(2);
		await publish(mapper, 'Five');
		expect(await notifications.unreadCount(follower.id)).toBe(2);
	});

	it('are marked as read only by whose they are', async () => {
		const { mapper, follower } = await createPair();
		await publish(mapper, 'Mine');
		const [entry] = await notifications.list(follower.id);
		await notifications.markRead(mapper.id, entry.id);
		expect(await notifications.unreadCount(follower.id)).toBe(1);
	});

	it.each([
		['private', { visibility: 'draft' }],
		['by link only', { visibility: 'unlisted' }],
		['hidden', { moderation: 'hidden' }],
		['removed', { moderation: 'removed' }],
		['taken down', { takenDown: true }],
		['without files', { filesPurged: true }]
	])('never show a level that is %s', async (name, changes) => {
		const { mapper, follower } = await createPair();
		const id = await publish(mapper, 'Gone');
		await publish(mapper, 'Stays');
		await setLevel(id, changes);
		expect(await titlesFor(follower.id)).toEqual([['Stays']]);
		expect((await notifications.list(follower.id))[0].levelCount).toBe(1);
	});

	it('leave out a notification whose levels are all gone', async () => {
		const { mapper, follower } = await createPair();
		const id = await publish(mapper, 'Gone');
		await setLevel(id, { moderation: 'hidden' });
		expect(await notifications.list(follower.id)).toEqual([]);
		expect(await notifications.unreadCount(follower.id)).toBe(0);
	});

	it('show nothing of a suspended mapper', async () => {
		const { mapper, follower } = await createPair();
		await publish(mapper, 'Held back');
		await setSuspended(mapper.id, true);
		expect(await notifications.list(follower.id)).toEqual([]);
		expect(await notifications.unreadCount(follower.id)).toBe(0);
		expect(await follows.list(follower.id)).toEqual([]);
		await setSuspended(mapper.id, false);
		expect(await notifications.unreadCount(follower.id)).toBe(1);
	});

	it('stay away between players of whom one has blocked the other', async () => {
		const { mapper, follower } = await createPair();
		await publish(mapper, 'Before');
		await friends.block(mapper.id, follower.id);
		expect(await notifications.list(follower.id)).toEqual([]);
		await publish(mapper, 'After');
		await friends.unblock(mapper.id, follower.id);
		expect(await titlesFor(follower.id)).toEqual([['Before']]);
	});

	it('go with their level', async () => {
		const { mapper, follower } = await createPair();
		const first = await publish(mapper, 'First');
		const second = await publish(mapper, 'Second');
		await levels.delete(mapper, first);
		expect(await titlesFor(follower.id)).toEqual([['Second']]);
		await levels.delete(mapper, second);
		expect(await storedFor(follower.id)).toEqual([]);
	});

	it('share the list with messages of the moderators, which stay when their level goes', async () => {
		const { mapper, follower } = await createPair();
		const id = await publish(mapper, 'Written about');
		await notifications.sendMessage(follower.id, { text: 'Your play counts now.', levelId: id });
		expect(await notifications.unreadCount(follower.id)).toBe(2);
		expect(await notifications.unreadCount(mapper.id)).toBe(0);
		const messageOf = async () =>
			(await notifications.list(follower.id)).find(({ kind }) => kind === 'message');
		const known = { text: 'Your play counts now.', isRead: false };
		expect(await messageOf()).toMatchObject({ ...known, levels: [{ title: 'Written about' }] });

		await friends.block(follower.id, mapper.id);
		await levels.delete(mapper, id);
		expect(await messageOf()).toMatchObject({ ...known, levels: [] });
		await notifications.markRead(follower.id, (await messageOf())?.id);
		expect(await notifications.unreadCount(follower.id)).toBe(0);
	});

	it('go with the accounts, as follows do', async () => {
		const { mapper, follower } = await createPair();
		await publish(mapper, 'Kept');
		await follows.removeAllOf(mapper.id);
		await notifications.removeAllOf(mapper.id);
		expect(await storedFor(follower.id)).toEqual([]);
		expect(await follows.list(follower.id)).toEqual([]);
	});

	it('are deleted a while after being read, and unread ones later', async () => {
		const { mapper, follower } = await createPair();
		await publish(mapper, 'Read');
		await notifications.markRead(follower.id);
		await publish(mapper, 'Unread');
		const removeAfter = async (days: number) => {
			await removeOldRecords(surreal, new Date(now.getTime() + days * day), 3);
			return (await storedFor(follower.id)).length;
		};
		expect(await removeAfter(29)).toBe(2);
		expect(await removeAfter(31)).toBe(1);
		expect(await removeAfter(91)).toBe(0);
	});
});
