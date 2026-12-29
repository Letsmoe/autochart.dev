/** Hiding, removing and restoring stages, with the mail their owner is owed. */
import { surql } from 'surrealdb';
import { services } from '#lib/server/app.ts';
import { assertImpartial, assertMay } from '#lib/server/auth/guards.ts';
import { queryFirst, type Queryable } from '#lib/server/db/client.ts';
import { logDecision, type Decision } from '#lib/server/moderation/moderation.ts';
import { settleReports } from '#lib/server/moderation/settleReports.ts';
import { statementOfReasons } from '#lib/server/moderation/statements.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { ModerationState } from '#lib/shared/catalogue.ts';
import { findStage, stageRecord } from './stageRecords';

const actionNames: Record<ModerationState, string> = {
	hidden: 'hide stage',
	removed: 'remove stage',
	visible: 'restore stage'
};

/** Also resolves the stage's open reports. */
export async function setStageModeration(
	database: Queryable,
	decision: Decision,
	state: ModerationState
): Promise<void> {
	const stage = await findStage(database, decision.targetId);
	if (!stage) throw new RequestError(404, 'There is no such stage.');
	const record = stageRecord(stage.id);
	await database.query(surql`UPDATE ${record} SET moderation = ${state}`);
	const settlement = { outcome: state, decidedBy: decision.admin.name };
	await database.query(settleReports('stage', record, settlement));
	await database.query(logDecision(decision, actionNames[state], stage.name));
}

async function explain(decision: Decision, state: ModerationState): Promise<void> {
	const { surreal, settings, mailer } = services();
	const target = await queryFirst<{ email: string; target: string }>(
		surreal,
		surql`SELECT owner.email AS email, name AS target FROM ${stageRecord(decision.targetId)}`
	);
	if (!target) return;
	const restriction = { action: `your stage was ${state}:`, note: decision.note };
	const contact = settings.operator.email;
	const statement = statementOfReasons(settings.takedownTexts, target, restriction, contact);
	mailer.send(statement.recipient, statement.content);
}

/** `decision.targetId` is the stage, `state` comes from a form. */
export async function decideOnStage(decision: Decision, state: string): Promise<void> {
	if (!Object.hasOwn(actionNames, state)) throw new RequestError(400, 'Unknown state.');
	const known = state as ModerationState;
	assertMay(decision.admin, 'models');
	const stage = await findStage(services().surreal, decision.targetId);
	assertImpartial(decision.admin, stage?.ownerId);
	await setStageModeration(services().surreal, decision, known);
	if (known !== 'visible') await explain(decision, known);
}
