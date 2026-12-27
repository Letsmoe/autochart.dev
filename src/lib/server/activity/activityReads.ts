/** The activity log as admin pages read it. Callers have to check with `requireActivityReader` first. */
import { BoundQuery, RecordId, surql, type DateTime } from 'surrealdb';
import { countByDay } from '#lib/server/admin/overview.ts';
import { queryRows, type Queryable } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import type {
	ActiveAccounts,
	ActivityAction,
	ActivityEntry,
	ActivitySubject,
	ActivityTimeline,
	ActivityTotals,
	BusyAccount,
	DayCount,
	PublishingShare,
	ReturningAccounts
} from '#lib/shared/activity.ts';

interface ActivityRow {
	action: ActivityAction;
	at: DateTime;
	subjectKind?: ActivitySubject['kind'];
	subjectId?: string;
}

const entriesPerPage = 50;
const busyAccountsShown = 20;
const day = 86_400_000;

function daysBefore(now: Date, days: number): Date {
	return new Date(now.getTime() - days * day);
}

/** Shapes are kept with the sabers. */
function subjectRecord(kind: ActivitySubject['kind'], id: string): RecordId {
	if (kind === 'level') return new RecordId('level', id);
	return new RecordId('saber', id);
}

async function titlesOf(database: Queryable, rows: ActivityRow[]): Promise<Map<string, string>> {
	const records = rows.flatMap(({ subjectKind, subjectId }) => {
		if (subjectKind === undefined || subjectId === undefined) return [];
		return [subjectRecord(subjectKind, subjectId)];
	});
	if (records.length === 0) return new Map();
	const titles = await queryRows<{ id: string; title: string }>(
		database,
		surql`SELECT record::id(id) AS id, title FROM ${records}`
	);
	return new Map(titles.map(({ id, title }) => [id, title]));
}

function toEntry(row: ActivityRow, titles: Map<string, string>): ActivityEntry {
	const entry: ActivityEntry = { action: row.action, at: row.at.toISOString() };
	const { subjectKind: kind, subjectId: id } = row;
	if (kind !== undefined && id !== undefined) entry.subject = { kind, id, title: titles.get(id) };
	return entry;
}

/** What one account did, newest first. `page` counts from 0. */
export async function readTimeline(
	database: Queryable,
	userId: string,
	page: number
): Promise<ActivityTimeline> {
	const rows = await queryRows<ActivityRow>(
		database,
		surql`SELECT action, at, subjectKind, subjectId FROM activity
			WHERE user = ${userRecord(userId)} ORDER BY at DESC
			LIMIT ${entriesPerPage + 1} START ${page * entriesPerPage}`
	);
	const shown = rows.slice(0, entriesPerPage);
	const titles = await titlesOf(database, shown);
	return {
		entries: shown.map((row) => toEntry(row, titles)),
		hasMore: rows.length > entriesPerPage
	};
}

/** How often one account did what in the last 90 days. */
export async function readTotals(database: Queryable, userId: string): Promise<ActivityTotals> {
	const rows = await queryRows<{ action: ActivityAction; total: number }>(
		database,
		surql`SELECT action, count() AS total FROM activity
			WHERE user = ${userRecord(userId)} GROUP BY action`
	);
	return Object.fromEntries(rows.map(({ action, total }) => [action, total]));
}

/** How much happened on each of the last 30 days, without gaps: on the whole site, or by one account. */
export async function readActivityDays(
	database: Queryable,
	now: Date,
	userId?: string
): Promise<DayCount[]> {
	const query = surql`SELECT day, count() AS total FROM
		(SELECT time::format(at, '%Y-%m-%d') AS day FROM activity WHERE at > ${daysBefore(now, 31)}`;
	if (userId !== undefined) query.append(surql` AND user = ${userRecord(userId)}`);
	const rows = await queryRows<{ day: string; total: number }>(
		database,
		query.append(surql`) GROUP BY day`)
	);
	const totals = new Map(rows.map(({ day: name, total }) => [name, total]));
	return countByDay([], now).map(({ day: name }) => ({
		day: name,
		count: totals.get(name) || 0
	}));
}

/** The accounts that did the most in the last 30 days. */
export async function readBusyAccounts(database: Queryable, now: Date): Promise<BusyAccount[]> {
	const rows = await queryRows<{ user: RecordId; total: number; lastAt: DateTime }>(
		database,
		surql`SELECT user, count() AS total, time::max(at) AS lastAt FROM activity
			WHERE at > ${daysBefore(now, 30)} GROUP BY user ORDER BY total DESC LIMIT ${busyAccountsShown}`
	);
	const accounts = await queryRows<{ id: string; name: string }>(
		database,
		surql`SELECT record::id(id) AS id, name FROM ${rows.map(({ user }) => user)}`
	);
	const names = new Map(accounts.map(({ id, name }) => [id, name]));
	return rows.flatMap(({ user, total, lastAt }) => {
		const name = names.get(idOf(user));
		if (name === undefined) return [];
		return [{ id: idOf(user), name, count: total, lastActiveAt: lastAt.toISOString() }];
	});
}

/** The accounts that did anything between two moments. */
async function activeBetween(database: Queryable, from: Date, until: Date): Promise<Set<string>> {
	const users = await queryRows<{ user: RecordId }>(
		database,
		surql`SELECT user FROM activity WHERE at >= ${from} AND at < ${until} GROUP BY user`
	);
	return new Set(users.map(({ user }) => idOf(user)));
}

/** Accounts active in the last day, 7 days and 30 days. */
export async function readActiveAccounts(database: Queryable, now: Date): Promise<ActiveAccounts> {
	const until = new Date(now.getTime() + 1);
	const [dayCount, week, month] = await Promise.all(
		[1, 7, 30].map((days) => activeBetween(database, daysBefore(now, days), until))
	);
	return { day: dayCount.size, week: week.size, month: month.size };
}

/** Of the accounts active in the week before last, how many were active in the last one too. */
export async function readReturningAccounts(
	database: Queryable,
	now: Date
): Promise<ReturningAccounts> {
	const weekAgo = daysBefore(now, 7);
	const before = await activeBetween(database, daysBefore(now, 14), weekAgo);
	const after = await activeBetween(database, weekAgo, new Date(now.getTime() + 1));
	return { before: before.size, returned: [...before].filter((id) => after.has(id)).length };
}

async function momentsOf(
	database: Queryable,
	action: ActivityAction,
	pick: 'math::min' | 'math::max'
): Promise<Map<string, number>> {
	const query = new BoundQuery(
		`SELECT user, ${pick}(time::unix(at)) AS moment FROM activity WHERE action = `
	);
	const rows = await queryRows<{ user: RecordId; moment: number }>(
		database,
		query.append(surql`${action} GROUP BY user`)
	);
	return new Map(rows.map(({ user, moment }) => [idOf(user), moment]));
}

/** How many of those who generate a level go on to publish one. */
export async function readPublishingShare(database: Queryable): Promise<PublishingShare> {
	const generated = await momentsOf(database, 'levelGenerated', 'math::min');
	const published = await momentsOf(database, 'levelPublished', 'math::max');
	const followed = [...generated].filter(([user, moment]) => Number(published.get(user)) >= moment);
	return { generated: generated.size, published: followed.length };
}
