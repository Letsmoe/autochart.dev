/** Hiding, removing and restoring levels, with the mail its owner is owed. */
import { services } from '#lib/server/app.ts';
import { assertImpartial, assertMay } from '#lib/server/auth/guards.ts';
import { findLevel } from '#lib/server/levels/levelRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { ModerationState } from '#lib/shared/catalogue.ts';
import { setLevelModeration, type Decision } from './moderation';
import { ownerOfLevel, statementOfReasons } from './statements';

const states: ModerationState[] = ['visible', 'hidden', 'removed'];

async function explain(decision: Decision, state: ModerationState): Promise<void> {
	const { surreal, settings, mailer } = services();
	const target = await ownerOfLevel(surreal, decision.targetId);
	if (!target) return;
	const restriction = { action: `your level was ${state}:`, note: decision.note };
	const contact = settings.operator.email;
	const statement = statementOfReasons(settings.takedownTexts, target, restriction, contact);
	mailer.send(statement.recipient, statement.content);
}

/** `decision.targetId` is the level, `state` comes from a form. */
export async function decideOnLevel(decision: Decision, state: string): Promise<void> {
	const known = states.find((candidate) => candidate === state);
	if (!known) throw new RequestError(400, 'Unknown state.');
	assertMay(decision.admin, 'levels');
	const level = await findLevel(services().surreal, decision.targetId);
	assertImpartial(decision.admin, level?.ownerId);
	await setLevelModeration(services().surreal, decision, known);
	if (known !== 'visible') await explain(decision, known);
}
