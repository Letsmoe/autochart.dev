/** What moderators do to levels. Each decision goes into the moderation log. */
import { surql, type BoundQuery } from 'surrealdb';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import type { Queryable } from '#lib/server/db/client.ts';
import { findLevel, levelRecord } from '#lib/server/levels/levelRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { ModerationState } from '#lib/shared/catalogue.ts';
import { settleReports } from './settleReports';

export interface Decision {
	admin: SessionUser;
	targetId: string;
	note: string;
}

const actionNames: Record<ModerationState, string> = {
	hidden: 'hide level',
	removed: 'remove level',
	visible: 'restore level'
};

/** The statement that logs a decision, to be run together with the change itself. */
export function logDecision(decision: Decision, action: string, targetLabel: string): BoundQuery {
	const entry = {
		actorId: decision.admin.id,
		actorName: decision.admin.name,
		action,
		targetId: decision.targetId,
		targetLabel,
		note: decision.note.slice(0, 1000)
	};
	return surql`CREATE moderationLog CONTENT ${entry}`;
}

/** Also resolves the level's open reports. Throws RequestError. */
export async function setLevelModeration(
	database: Queryable,
	decision: Decision,
	state: ModerationState
): Promise<void> {
	const level = await findLevel(database, decision.targetId);
	if (!level) throw new RequestError(404, 'There is no such level.');
	const record = levelRecord(level.id);
	await database.query(surql`UPDATE ${record} SET moderation = ${state}`);
	const settlement = { outcome: state, decidedBy: decision.admin.name };
	await database.query(settleReports('level', record, settlement));
	await database.query(logDecision(decision, actionNames[state], level.title));
}
