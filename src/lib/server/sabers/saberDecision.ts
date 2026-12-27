/** Hiding, removing and restoring sabers and shapes, with the mail their owner is owed. */
import { surql } from 'surrealdb';
import { services } from '#lib/server/app.ts';
import { assertImpartial, assertMay } from '#lib/server/auth/guards.ts';
import { queryFirst, type Queryable } from '#lib/server/db/client.ts';
import { logDecision, type Decision } from '#lib/server/moderation/moderation.ts';
import { settleReports } from '#lib/server/moderation/settleReports.ts';
import { statementOfReasons } from '#lib/server/moderation/statements.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { ModerationState } from '#lib/shared/catalogue.ts';
import type { ModelKind } from '#lib/shared/sabers.ts';
import { findSaber, saberRecord } from './saberRecords';

const actionVerbs: Record<ModerationState, string> = {
	hidden: 'hide',
	removed: 'remove',
	visible: 'restore'
};

/** Also resolves the saber's open reports. While it is removed, nobody can publish its model again. */
export async function setSaberModeration(
	database: Queryable,
	decision: Decision,
	state: ModerationState
): Promise<void> {
	const saber = await findSaber(database, decision.targetId);
	if (!saber) throw new RequestError(404, 'There is no such saber or shape.');
	const record = saberRecord(saber.id);
	await database.query(surql`UPDATE ${record} SET moderation = ${state}`);
	const settlement = { outcome: state, decidedBy: decision.admin.name };
	await database.query(settleReports('saber', record, settlement));
	const action = `${actionVerbs[state]} ${saber.kind}`;
	await database.query(logDecision(decision, action, saber.title));
}

async function explain(decision: Decision, state: ModerationState): Promise<void> {
	const { surreal, settings, mailer } = services();
	const target = await queryFirst<{ email: string; target: string; kind: ModelKind }>(
		surreal,
		surql`SELECT owner.email AS email, title AS target, kind
			FROM ${saberRecord(decision.targetId)}`
	);
	if (!target) return;
	const restriction = { action: `your ${target.kind} was ${state}:`, note: decision.note };
	const contact = settings.operator.email;
	const statement = statementOfReasons(settings.takedownTexts, target, restriction, contact);
	mailer.send(statement.recipient, statement.content);
}

/** `decision.targetId` is the saber or shape, `state` comes from a form. */
export async function decideOnSaber(decision: Decision, state: string): Promise<void> {
	if (!Object.hasOwn(actionVerbs, state)) throw new RequestError(400, 'Unknown state.');
	const known = state as ModerationState;
	assertMay(decision.admin, 'models');
	const saber = await findSaber(services().surreal, decision.targetId);
	assertImpartial(decision.admin, saber?.ownerId);
	await setSaberModeration(services().surreal, decision, known);
	if (known !== 'visible') await explain(decision, known);
}
