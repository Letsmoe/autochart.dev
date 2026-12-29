/** Reports about unfinished levels that others may watch, and what moderators do about them. */
import { surql } from 'surrealdb';
import { services } from '#lib/server/app.ts';
import { assertImpartial, assertMay } from '#lib/server/auth/guards.ts';
import { queryFirst, type Queryable } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { logDecision, type Decision } from '#lib/server/moderation/moderation.ts';
import type { NewReport } from '#lib/server/moderation/reports.ts';
import { settleReports } from '#lib/server/moderation/settleReports.ts';
import { statementOfReasons } from '#lib/server/moderation/statements.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { ModerationState } from '#lib/shared/catalogue.ts';
import { findOpenLevel, openLevelRecord } from './openLevelRecords';

const actionNames: Record<ModerationState, string> = {
	hidden: 'hide unfinished level',
	removed: 'remove unfinished level',
	visible: 'restore unfinished level'
};

export async function createOpenLevelReport(
	database: Queryable,
	level: { id: string; title: string },
	report: NewReport,
	reporterId: string | undefined
): Promise<void> {
	const content = {
		...report,
		openLevel: openLevelRecord(level.id),
		openLevelTitle: level.title,
		reporter: reporterId && userRecord(reporterId)
	};
	await database.query(surql`CREATE openLevelReport CONTENT ${content}`);
}

/** Also resolves its open reports. Whoever is watching has to be sent away afterwards. */
export async function setOpenLevelModeration(
	database: Queryable,
	decision: Decision,
	state: ModerationState
): Promise<void> {
	const level = await findOpenLevel(database, decision.targetId);
	if (!level) throw new RequestError(404, 'There is no such level.');
	const record = openLevelRecord(level.id);
	await database.query(surql`UPDATE ${record} SET moderation = ${state}`);
	const settlement = { outcome: state, decidedBy: decision.admin.name };
	await database.query(settleReports('openLevel', record, settlement));
	await database.query(logDecision(decision, actionNames[state], level.title));
}

async function explain(decision: Decision, state: ModerationState): Promise<void> {
	const { surreal, settings, mailer } = services();
	const target = await queryFirst<{ email: string; target: string }>(
		surreal,
		surql`SELECT owner.email AS email, level.songName OR 'A finished level' AS target
			FROM ${openLevelRecord(decision.targetId)}`
	);
	if (!target) return;
	const restriction = { action: `your unfinished level was ${state}:`, note: decision.note };
	const contact = settings.operator.email;
	const statement = statementOfReasons(settings.takedownTexts, target, restriction, contact);
	mailer.send(statement.recipient, statement.content);
}

/** `decision.targetId` is the id viewers know, `state` comes from a form. */
export async function decideOnOpenLevel(decision: Decision, state: string): Promise<void> {
	if (!Object.hasOwn(actionNames, state)) throw new RequestError(400, 'Unknown state.');
	const known = state as ModerationState;
	assertMay(decision.admin, 'levels');
	const { surreal, openLevels } = services();
	const level = await findOpenLevel(surreal, decision.targetId);
	assertImpartial(decision.admin, level?.ownerId);
	await setOpenLevelModeration(surreal, decision, known);
	await openLevels.closeForbidden();
	if (known !== 'visible') await explain(decision, known);
}
