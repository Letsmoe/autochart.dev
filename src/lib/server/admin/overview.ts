/** The numbers of the admin's overview. */
import { BoundQuery, surql, type DateTime } from 'surrealdb';
import { may, type SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows, type Queryable } from '#lib/server/db/client.ts';
import { listable } from '#lib/server/levels/search.ts';
import { reportTableNames } from '#lib/server/moderation/reportQueue.ts';
import { addDays } from '#lib/server/takedowns/time.ts';
import type { DayCount } from '#lib/shared/activity.ts';

/** What waits for a person. */
export interface OpenWork {
	reports: number;
	/** Notices held back and objections. */
	takedowns: number;
	/** Levels and plays before they count in the rankings. */
	verification: number;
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

/** The part of the overview that a viewer's rights cover. */
export interface ShownOverview {
	totals: Partial<Overview['totals']>;
	uploads?: DayCount[];
	signUps?: DayCount[];
}

const daysShown = 30;

export function openWorkFor(viewer: SessionUser, work: OpenWork): Partial<OpenWork> {
	const shown: Partial<OpenWork> = {};
	if (may(viewer, 'reports')) shown.reports = work.reports;
	if (may(viewer, 'takedowns')) shown.takedowns = work.takedowns;
	if (may(viewer, 'scores')) shown.verification = work.verification;
	return shown;
}

export function overviewFor(viewer: SessionUser, overview: Overview): ShownOverview {
	const { totals, uploads, signUps } = overview;
	const shown: ShownOverview = { totals: {} };
	if (may(viewer, 'levels')) {
		shown.totals.publicLevels = totals.publicLevels;
		shown.totals.downloads = totals.downloads;
		shown.uploads = uploads;
	}
	if (may(viewer, 'accounts')) {
		shown.totals.accounts = totals.accounts;
		shown.signUps = signUps;
	}
	if (may(viewer, 'suspensions')) shown.totals.suspendedAccounts = totals.suspendedAccounts;
	if (may(viewer, 'songs')) shown.totals.blockedSongs = totals.blockedSongs;
	return shown;
}

async function count(database: Queryable, source: BoundQuery): Promise<number> {
	const query = surql`SELECT count() AS total FROM `.append(source).append(surql` GROUP ALL`);
	const row = await queryFirst<{ total: number }>(database, query);
	return row?.total || 0;
}

async function countOpenReports(database: Queryable): Promise<number> {
	const totals = await Promise.all(
		reportTableNames.map((table) =>
			count(database, new BoundQuery(`${table} WHERE status = 'open'`))
		)
	);
	return totals.reduce((sum, total) => sum + total, 0);
}

export async function countOpenWork(database: Queryable): Promise<OpenWork> {
	const [held, objections, verification] = await Promise.all([
		count(database, surql`takedownNotice WHERE status = 'held'`),
		count(database, surql`takedownComplaint WHERE answeredAt = NONE`),
		count(database, surql`verificationEntry WHERE state = 'waiting'`)
	]);
	const reports = await countOpenReports(database);
	return { reports, takedowns: held + objections, verification };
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
