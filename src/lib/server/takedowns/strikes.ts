/**
 * Strikes against an account: one for each level or saber a copyright notice took down, and those that
 * moderators gave. They count for a limited time, and not once a moderator has forgiven them.
 */
import { surql, type DateTime } from 'surrealdb';
import { queryRows } from '#lib/server/db/client.ts';
import type { TakedownContext } from './context';
import { findAccount, findNotices, type Account } from './records';
import { addDays } from './time';
import { strikingStatuses } from './types';

export interface Strike {
	source: 'notice' | 'moderator';
	/** Of a moderator's strike; one from a notice goes away with the notice. */
	id?: string;
	/** Of the level a notice took down. */
	levelId?: string;
	reason: string;
	createdAt: Date;
	revoked: boolean;
	/** Neither revoked, nor forgiven, nor too old. */
	counts: boolean;
}

type FoundStrike = Omit<Strike, 'counts'>;

/** Strikes only need the rules and the time. */
export type StrikeContext = Pick<TakedownContext, 'surreal' | 'rules' | 'clock'>;

export interface StrikeRow {
	id: string;
	userId: string;
	reason: string;
	createdAt: DateTime;
	revokedAt?: DateTime;
}

/** One for each level, however many notices there are, and as old as the newest of them. */
async function noticeStrikes(context: StrikeContext, userId: string): Promise<FoundStrike[]> {
	const notices = await findNotices(
		context.surreal,
		surql`uploaderId = ${userId} AND status IN ${strikingStatuses} AND takenDownAt != NONE
			ORDER BY takenDownAt ASC`
	);
	const byLevel = new Map(notices.map((notice) => [notice.levelId, notice]));
	return [...byLevel.values()].map((notice) => ({
		source: 'notice',
		levelId: notice.levelId,
		reason: `Copyright notice against “${notice.levelTitle}”`,
		createdAt: notice.takenDownAt || notice.createdAt,
		revoked: false
	}));
}

async function moderatorStrikes(context: StrikeContext, userId: string): Promise<FoundStrike[]> {
	const rows = await queryRows<StrikeRow>(
		context.surreal,
		surql`SELECT *, record::id(id) AS id FROM strike WHERE userId = ${userId}`
	);
	return rows.map(({ id, reason, createdAt, revokedAt }) => ({
		source: 'moderator',
		id,
		reason,
		createdAt: createdAt.toDate(),
		revoked: revokedAt !== undefined
	}));
}

function countingSince(context: StrikeContext, account: Account | undefined): Date {
	const oldest = addDays(context.clock(), -context.rules.strikeDays);
	const forgiven = account?.strikesCountFrom?.toDate();
	if (forgiven && forgiven > oldest) return forgiven;
	return oldest;
}

/** Newest first, also those that no longer count. */
export async function listStrikes(context: StrikeContext, userId: string): Promise<Strike[]> {
	const since = countingSince(context, await findAccount(context.surreal, userId));
	const strikes = [
		...(await noticeStrikes(context, userId)),
		...(await moderatorStrikes(context, userId))
	];
	return strikes
		.map((strike) => ({ ...strike, counts: !strike.revoked && strike.createdAt > since }))
		.sort((first, second) => +second.createdAt - +first.createdAt);
}

export async function countStrikes(context: StrikeContext, userId: string): Promise<number> {
	const strikes = await listStrikes(context, userId);
	return strikes.filter((strike) => strike.counts).length;
}
