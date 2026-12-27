/** The numbers of the admin's overview. */
import { BoundQuery, surql, type DateTime } from 'surrealdb';
import { queryFirst, queryRows, type Queryable } from '#lib/server/db/client.ts';
import { listable } from '#lib/server/levels/search.ts';
import { addDays } from '#lib/server/takedowns/time.ts';

/** What waits for a person. */
export interface OpenWork {
	reports: number;
	/** Notices held back and objections. */
	takedowns: number;
}

export interface DayCount {
	/** `YYYY-MM-DD`, in UTC. */
	day: string;
	count: number;
}

export interface Overview {
	totals: {
		publicLevels: number;
		accounts: number;
		suspendedAccounts: number;
		blockedSongs: number;
		downloads: number;
	};
	uploads: DayCount[];
	signUps: DayCount[];
}

const daysShown = 30;

async function count(database: Queryable, source: BoundQuery): Promise<number> {
	const query = surql`SELECT count() AS total FROM `.append(source).append(surql` GROUP ALL`);
	const row = await queryFirst<{ total: number }>(database, query);
	return row?.total || 0;
}

export async function countOpenWork(database: Queryable): Promise<OpenWork> {
	const [levelReports, saberReports, held, objections] = await Promise.all([
		count(database, surql`report WHERE status = 'open'`),
		count(database, surql`saberReport WHERE status = 'open'`),
		count(database, surql`takedownNotice WHERE status = 'held'`),
		count(database, surql`takedownComplaint WHERE answeredAt = NONE`)
	]);
	return { reports: levelReports + saberReports, takedowns: held + objections };
}

function dayOf(date: Date): string {
	return date.toISOString().slice(0, 10);
}

/** One entry for each of the last days, also for those on which nothing happened. */
export function countByDay(dates: Date[], now: Date): DayCount[] {
	const counts = new Map<string, number>();
	for (let age = daysShown - 1; age >= 0; age -= 1) {
		counts.set(dayOf(addDays(now, -age)), 0);
	}
	for (const day of dates.map(dayOf)) {
		const known = counts.get(day);
		if (known !== undefined) counts.set(day, known + 1);
	}
	return [...counts].map(([day, total]) => ({ day, count: total }));
}

async function createdByDay(database: Queryable, table: 'level' | 'user', now: Date) {
	const query = new BoundQuery(`SELECT VALUE createdAt FROM ${table} WHERE createdAt > `);
	const dates = await queryRows<DateTime>(
		database,
		query.append(surql`${addDays(now, -daysShown)}`)
	);
	return countByDay(
		dates.map((date) => date.toDate()),
		now
	);
}

async function totalDownloads(database: Queryable): Promise<number> {
	const row = await queryFirst<{ total: number }>(
		database,
		surql`SELECT math::sum(downloadCount) AS total FROM level GROUP ALL`
	);
	return row?.total || 0;
}

export async function readOverview(database: Queryable, now: Date): Promise<Overview> {
	const [publicLevels, accounts, suspendedAccounts, blockedSongs, downloads, uploads, signUps] =
		await Promise.all([
			count(database, new BoundQuery(`level WHERE ${listable}`)),
			count(database, surql`user`),
			count(database, surql`user WHERE suspended = true`),
			count(database, surql`song WHERE blockedAt != NONE`),
			totalDownloads(database),
			createdByDay(database, 'level', now),
			createdByDay(database, 'user', now)
		]);
	return {
		totals: { publicLevels, accounts, suspendedAccounts, blockedSongs, downloads },
		uploads,
		signUps
	};
}
