/** What moderators do to profiles. Each decision is logged and its account told why by mail. */
import { surql } from 'surrealdb';
import { services } from '#lib/server/app.ts';
import { assertImpartial, assertMay } from '#lib/server/auth/guards.ts';
import { queryFirst } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { logDecision, type Decision } from '#lib/server/moderation/moderation.ts';
import { settleReports } from '#lib/server/moderation/settleReports.ts';
import { statementOfReasons } from '#lib/server/moderation/statements.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { ReportOutcome } from '#lib/shared/catalogue.ts';
import { changeProfile, findProfile } from './profileRecords';

interface Account {
	email: string;
	target: string;
}

/** `decision.targetId` is the account in all of these. */
async function requireAccount({ admin, targetId }: Decision): Promise<Account> {
	assertMay(admin, 'profiles');
	assertImpartial(admin, targetId);
	const account = await queryFirst<Account>(
		services().surreal,
		surql`SELECT email, name AS target FROM ${userRecord(targetId)}`
	);
	if (!account) throw new RequestError(404, 'There is no such account.');
	return account;
}

function explain(decision: Decision, account: Account, action: string): void {
	const { settings, mailer } = services();
	const restriction = { action, note: decision.note };
	const contact = settings.operator.email;
	const statement = statementOfReasons(settings.takedownTexts, account, restriction, contact);
	mailer.send(statement.recipient, statement.content);
}

async function settle(decision: Decision, outcome: ReportOutcome): Promise<void> {
	const settlement = { outcome, decidedBy: decision.admin.name };
	const account = userRecord(decision.targetId);
	await services().surreal.query(settleReports('profile', account, settlement));
}

export async function clearPicture(decision: Decision): Promise<void> {
	const { surreal, profiles } = services();
	const account = await requireAccount(decision);
	if (!(await profiles.removePicture(decision.targetId))) {
		throw new RequestError(409, 'There is no picture to remove.');
	}
	await settle(decision, 'pictureRemoved');
	await surreal.query(logDecision(decision, 'remove picture', account.target));
	explain(decision, account, 'we removed the picture from the profile of');
}

export async function clearBio(decision: Decision): Promise<void> {
	const { surreal } = services();
	const account = await requireAccount(decision);
	const { bio } = await findProfile(surreal, decision.targetId);
	if (!bio) throw new RequestError(409, 'There is no bio to remove.');
	await changeProfile(surreal, decision.targetId, { bio: '' });
	await settle(decision, 'bioRemoved');
	await surreal.query(logDecision(decision, 'remove bio', account.target));
	explain(decision, account, `we removed this bio: “${bio}” from the profile of`);
}

/** Keeps an account off the featured players, or lets it be featured again. */
export async function setFeaturedHidden(
	decision: Decision,
	featuredHidden: boolean
): Promise<void> {
	const { surreal } = services();
	const account = await requireAccount(decision);
	await changeProfile(surreal, decision.targetId, { featuredHidden });
	if (!featuredHidden) {
		await surreal.query(logDecision(decision, 'allow featuring', account.target));
		return;
	}
	await surreal.query(logDecision(decision, 'hide from featured', account.target));
	explain(decision, account, 'we no longer show among the featured players');
}
