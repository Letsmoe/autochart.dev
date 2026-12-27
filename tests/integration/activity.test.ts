import { surql, type Surreal } from 'surrealdb';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ActivityLog } from '#lib/server/activity/activityLog.ts';
import { readAccountStatistics } from '#lib/server/activity/accountStatistics.ts';
import {
	readActiveAccounts,
	readActivityDays,
	readBusyAccounts,
	readPublishingShare,
	readReturningAccounts,
	readTimeline,
	readTotals
} from '#lib/server/activity/activityReads.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { createTestDatabase } from '../support/testDatabase';

const day = 86_400_000;
const today = new Date('2027-01-31T12:00:00Z');
let now = today;
let surreal: Surreal;
let remove: () => Promise<void>;
let log: ActivityLog;

async function createUser(id: string) {
	const user = { name: id, email: `${id}@example.org`, role: 'user', emailVerified: true };
	const stored = { ...user, createdAt: new Date(), updatedAt: new Date() };
	await surreal.query(surql`CREATE ${userRecord(id)} CONTENT ${stored}`);
}

function daysAgo(days: number, act: () => void) {
	now = new Date(today.getTime() - days * day);
	act();
	now = today;
}

beforeAll(async () => {
	({ surreal, remove } = await createTestDatabase());
	await runMigrations(surreal);
	for (const id of ['anna', 'ben', 'carl']) await createUser(id);
});

beforeEach(async () => {
	await surreal.query(surql`DELETE activity`);
	log = new ActivityLog(surreal, () => now);
});

afterAll(() => remove());

describe('the activity log', () => {
	it('keeps what an account did, newest first, with totals', async () => {
		daysAgo(2, () => log.record('anna', 'signedIn'));
		log.record('anna', 'levelRated', { kind: 'level', id: 'gone12345' });
		log.record('ben', 'signedIn');
		await log.flush();
		const { entries, hasMore } = await readTimeline(surreal, 'anna', 0);
		expect(hasMore).toBe(false);
		expect(entries).toEqual([
			{
				action: 'levelRated',
				at: today.toISOString(),
				subject: { kind: 'level', id: 'gone12345', title: undefined }
			},
			{ action: 'signedIn', at: new Date(today.getTime() - 2 * day).toISOString() }
		]);
		expect(await readTotals(surreal, 'anna')).toEqual({ signedIn: 1, levelRated: 1 });
	});

	it('shows long timelines in pages', async () => {
		for (let index = 0; index < 60; index++) log.record('anna', 'levelDownloaded');
		await log.flush();
		expect(await readTimeline(surreal, 'anna', 0)).toMatchObject({ hasMore: true });
		expect((await readTimeline(surreal, 'anna', 1)).entries).toHaveLength(10);
	});

	it('stops and is emptied for who objects, also for what was not yet written', async () => {
		log.record('anna', 'signedIn');
		await log.flush();
		log.record('anna', 'levelPlayed');
		await log.setObjection('anna', true);
		log.record('anna', 'levelRated');
		log.record('ben', 'levelRated');
		await log.flush();
		expect(await log.hasObjected('anna')).toBe(true);
		expect((await readTimeline(surreal, 'anna', 0)).entries).toEqual([]);
		expect((await readTimeline(surreal, 'ben', 0)).entries).toHaveLength(1);
		await log.setObjection('anna', false);
		log.record('anna', 'levelRated');
		await log.flush();
		expect((await readTimeline(surreal, 'anna', 0)).entries).toHaveLength(1);
	});

	it('forgets after 90 days, and everything of a deleted account', async () => {
		daysAgo(91, () => log.record('anna', 'signedIn'));
		daysAgo(89, () => log.record('anna', 'signedIn'));
		await log.flush();
		await log.removeOld();
		expect((await readTimeline(surreal, 'anna', 0)).entries).toHaveLength(1);
		log.record('anna', 'signedIn');
		await log.removeAllOf('anna');
		await log.flush();
		expect((await readTimeline(surreal, 'anna', 0)).entries).toEqual([]);
	});

	it('never throws while recording, even without a database', () => {
		const broken = new ActivityLog(undefined as unknown as Surreal, () => now);
		for (let index = 0; index < 6000; index++) broken.record('anna', 'signedIn');
		expect(() => broken.record('anna', 'signedIn')).not.toThrow();
	});
});

describe('statistics', () => {
	it('count active and returning accounts', async () => {
		log.record('anna', 'signedIn');
		daysAgo(3, () => log.record('ben', 'signedIn'));
		daysAgo(10, () => log.record('ben', 'signedIn'));
		daysAgo(12, () => log.record('carl', 'signedIn'));
		await log.flush();
		expect(await readActiveAccounts(surreal, today)).toEqual({ day: 1, week: 2, month: 3 });
		expect(await readReturningAccounts(surreal, today)).toEqual({ before: 2, returned: 1 });
	});

	it('count what happened on each day, on the site and by one account', async () => {
		log.record('anna', 'signedIn');
		log.record('ben', 'signedIn');
		daysAgo(2, () => log.record('anna', 'levelRated'));
		daysAgo(40, () => log.record('anna', 'signedIn'));
		await log.flush();
		const site = await readActivityDays(surreal, today);
		expect(site).toHaveLength(30);
		expect(site.at(-1)).toEqual({ day: '2027-01-31', count: 2 });
		expect(site.at(-3)).toEqual({ day: '2027-01-29', count: 1 });
		expect(site.reduce((sum, { count }) => sum + count, 0)).toBe(3);
		expect((await readActivityDays(surreal, today, 'ben')).at(-1)?.count).toBe(1);
	});

	it('list the accounts that did the most first', async () => {
		log.record('ben', 'signedIn');
		daysAgo(1, () => log.record('anna', 'levelRated'));
		daysAgo(3, () => log.record('anna', 'levelRated'));
		daysAgo(40, () => log.record('carl', 'signedIn'));
		await log.flush();
		expect(await readBusyAccounts(surreal, today)).toEqual([
			{
				id: 'anna',
				name: 'anna',
				count: 2,
				lastActiveAt: new Date(today.getTime() - day).toISOString()
			},
			{ id: 'ben', name: 'ben', count: 1, lastActiveAt: today.toISOString() }
		]);
	});

	it('are all zero for an account that has done nothing', async () => {
		expect(await readAccountStatistics(surreal, 'carl')).toEqual({
			levels: { total: 0, public: 0, unfinished: 0, downloads: 0, thumbsUp: 0, thumbsDown: 0 },
			given: { ratings: 0, comments: 0 },
			headsets: { count: 0 },
			plays: { total: 0, flagged: 0 },
			ranking: undefined,
			isExcluded: false,
			storedBytes: { levels: 0, unfinished: 0, headsetSongs: 0, recordings: 0 }
		});
	});

	it('tell how many go from generating to publishing, in that order', async () => {
		daysAgo(5, () => log.record('anna', 'levelGenerated'));
		daysAgo(4, () => log.record('anna', 'levelPublished'));
		daysAgo(5, () => log.record('ben', 'levelPublished'));
		daysAgo(4, () => log.record('ben', 'levelGenerated'));
		log.record('carl', 'levelGenerated');
		await log.flush();
		expect(await readPublishingShare(surreal)).toEqual({ generated: 3, published: 1 });
	});
});
