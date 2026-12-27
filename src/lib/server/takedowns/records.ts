/** Reading takedown notices and the accounts they concern. */
import { RecordId, surql, type BoundQuery, type DateTime, type Surreal } from 'surrealdb';
import { queryFirst, queryRows, type Queryable } from '#lib/server/db/client.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { standingStatuses, type Notice } from './types';

export interface Account {
	id: string;
	name: string;
	email: string;
	role: string;
	suspended: boolean;
	suspendedBy?: string;
	strikesCountFrom?: DateTime;
}

const noticeId = /^[a-z0-9]{8,40}$/;

export function noticeRecord(id: string): RecordId {
	return new RecordId('takedownNotice', id);
}

function toDate(value: DateTime | Date | undefined): Date | undefined {
	if (!value) return undefined;
	return new Date(value.toString());
}

function toNotice(row: Notice): Notice {
	return {
		...row,
		createdAt: toDate(row.createdAt) as Date,
		confirmedAt: toDate(row.confirmedAt),
		counteredAt: toDate(row.counteredAt),
		takenDownAt: toDate(row.takenDownAt),
		filesDeleteAt: toDate(row.filesDeleteAt),
		restoreAt: toDate(row.restoreAt),
		courtDeadline: toDate(row.courtDeadline)
	};
}

/** `condition` is the text after `WHERE`. */
export async function findNotices(database: Queryable, condition: BoundQuery): Promise<Notice[]> {
	const query = surql`SELECT *, record::id(id) AS id FROM takedownNotice WHERE `.append(condition);
	const rows = await queryRows<Notice>(database, query);
	return rows.map(toNotice);
}

export async function findNotice(database: Queryable, id: string): Promise<Notice | undefined> {
	if (!noticeId.test(id)) return undefined;
	const notices = await findNotices(database, surql`id = ${noticeRecord(id)}`);
	return notices[0];
}

export async function findAccount(surreal: Surreal, userId: string): Promise<Account | undefined> {
	return queryFirst<Account>(
		surreal,
		surql`SELECT record::id(id) AS id, name, email, role, suspended, suspendedBy, strikesCountFrom
			FROM ${new RecordId('user', userId)}`
	);
}

export async function requireAccount(surreal: Surreal, userId: string): Promise<Account> {
	const account = await findAccount(surreal, userId);
	if (!account) throw new RequestError(404, 'There is no such account.');
	return account;
}

/** Whether another notice than this one stands against the level. */
export async function hasOtherStandingNotice(database: Queryable, notice: Notice) {
	const others = await findNotices(
		database,
		surql`levelId = ${notice.levelId} AND status IN ${standingStatuses}
			AND id != ${noticeRecord(notice.id)}`
	);
	return others.length > 0;
}
