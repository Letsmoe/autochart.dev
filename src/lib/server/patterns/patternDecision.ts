/** Hiding, removing and restoring patterns, with the mail their owner is owed. */
import { surql } from 'surrealdb';
import { services } from '#lib/server/app.ts';
import { assertImpartial, assertMay } from '#lib/server/auth/guards.ts';
import { queryFirst, type Queryable } from '#lib/server/db/client.ts';
import { logDecision, type Decision } from '#lib/server/moderation/moderation.ts';
import { settleReports } from '#lib/server/moderation/settleReports.ts';
import { statementOfReasons } from '#lib/server/moderation/statements.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { ModerationState } from '#lib/shared/catalogue.ts';
import { findPattern, patternRecord } from './patternRecords';

const actionNames: Record<ModerationState, string> = {
	hidden: 'hide pattern',
	removed: 'remove pattern',
	visible: 'restore pattern'
};

/** Also resolves the pattern's open reports. */
export async function setPatternModeration(
	database: Queryable,
	decision: Decision,
	state: ModerationState
): Promise<void> {
	const pattern = await findPattern(database, decision.targetId);
	if (!pattern) throw new RequestError(404, 'There is no such pattern.');
	const record = patternRecord(pattern.id);
	await database.query(surql`UPDATE ${record} SET moderation = ${state}`);
	const settlement = { outcome: state, decidedBy: decision.admin.name };
	await database.query(settleReports('pattern', record, settlement));
	await database.query(logDecision(decision, actionNames[state], pattern.name));
}

async function explain(decision: Decision, state: ModerationState): Promise<void> {
	const { surreal, settings, mailer } = services();
	const target = await queryFirst<{ email: string; target: string }>(
		surreal,
		surql`SELECT owner.email AS email, name AS target FROM ${patternRecord(decision.targetId)}`
	);
	if (!target) return;
	const restriction = { action: `your pattern was ${state}:`, note: decision.note };
	const contact = settings.operator.email;
	const statement = statementOfReasons(settings.takedownTexts, target, restriction, contact);
	mailer.send(statement.recipient, statement.content);
}

/** `decision.targetId` is the pattern, `state` comes from a form. */
export async function decideOnPattern(decision: Decision, state: string): Promise<void> {
	if (!Object.hasOwn(actionNames, state)) throw new RequestError(400, 'Unknown state.');
	const known = state as ModerationState;
	assertMay(decision.admin, 'models');
	const pattern = await findPattern(services().surreal, decision.targetId);
	assertImpartial(decision.admin, pattern?.ownerId);
	await setPatternModeration(services().surreal, decision, known);
	if (known !== 'visible') await explain(decision, known);
}
