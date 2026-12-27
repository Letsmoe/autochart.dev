/** What moderators and the takedown process did, as one list. */
import { surql, type DateTime } from 'surrealdb';
import { queryRows, type Queryable } from '#lib/server/db/client.ts';

export interface Activity {
	/** ISO 8601 */
	createdAt: string;
	/** An account's name, or `system`, `claimant` or `uploader`. */
	actor: string;
	action: string;
	/** The name of the account or level it was about, if there is one. */
	target: string;
	note: string;
}

type ActivityRow = Omit<Activity, 'createdAt'> & { createdAt: DateTime };

/** Newest first. What was written about copyright notices can hold names and addresses. */
export async function readActivity(
	database: Queryable,
	limit: number,
	{ showsNoticeTexts } = { showsNoticeTexts: true }
): Promise<Activity[]> {
	const decisions = await queryRows<ActivityRow>(
		database,
		surql`SELECT createdAt, actorName AS actor, action, targetLabel AS target, note
			FROM moderationLog ORDER BY createdAt DESC LIMIT ${limit}`
	);
	const steps = await queryRows<ActivityRow>(
		database,
		surql`SELECT createdAt, action,
				IF noticeId != '' AND ${!showsNoticeTexts} { '' } ELSE { detail } AS note,
				type::record('user', actor).name ?? actor AS actor,
				IF noticeId = '' { '' } ELSE {
					type::record('takedownNotice', noticeId).levelTitle ?? noticeId
				} AS target
			FROM takedownLog ORDER BY createdAt DESC LIMIT ${limit}`
	);
	const activities = [...decisions, ...steps].map((row) => ({
		...row,
		createdAt: row.createdAt.toISOString()
	}));
	return activities
		.sort((first, second) => second.createdAt.localeCompare(first.createdAt))
		.slice(0, limit);
}
