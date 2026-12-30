/**
 * Suspending accounts: by itself after too many strikes, or by a moderator for a time or for good. A
 * suspended account cannot sign in and its levels are offline.
 */
import { surql, type BoundQuery } from 'surrealdb';
import { assertAbove } from '#lib/server/auth/guards.ts';
import { queryRows } from '#lib/server/db/client.ts';
import { messageAndMail } from '#lib/server/following/playerMessage.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { logDecision, type Decision } from '#lib/server/moderation/moderation.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { commit, logEntry, type TakedownContext } from './context';
import { composeMessage, type MailParts } from './mails';
import { accountMailValues, formatDay } from './notifications';
import { findAccount, requireAccount, type Account } from './records';
import { countStrikes } from './strikes';

interface Suspension {
	by: 'strikes' | 'moderator';
	/** Missing for one without an end. */
	until?: Date;
	reason: string;
}

const longestReason = 1000;

const liftedMail: MailParts = {
	subject: 'unsuspendedSubject',
	paragraphs: ['unsuspendedBody']
};
const strikesMail: MailParts = {
	subject: 'suspendedSubject',
	paragraphs: ['suspendedBody', 'redress']
};
const decisionMail: MailParts = {
	subject: 'moderationSubject',
	paragraphs: ['moderationBody', 'moderationRedress']
};

function suspendStatements(userId: string, { by, until, reason }: Suspension): BoundQuery[] {
	return [
		surql`UPDATE ${userRecord(userId)} SET suspended = true, suspendedBy = ${by},
			suspendedUntil = ${until}, suspensionReason = ${reason}`,
		surql`DELETE session WHERE userId = ${userId}`
	];
}

function liftStatement(userId: string): BoundQuery {
	return surql`UPDATE ${userRecord(userId)} SET suspended = false, suspendedBy = NONE,
		suspendedUntil = NONE, suspensionReason = NONE`;
}

function suspensionMail(
	context: TakedownContext,
	account: Account,
	parts: MailParts,
	values: Record<string, string> = {}
): BoundQuery[] {
	const now = context.clock();
	const allValues = { ...accountMailValues(context), ...values };
	const key = `${account.id}-${parts.subject}-${now.getTime()}`;
	return messageAndMail(account, composeMessage(context.texts, parts, allValues), key, now);
}

async function suspendForStrikes(context: TakedownContext, account: Account): Promise<void> {
	const { strikeLimit, strikeDays } = context.rules;
	const reason = `${strikeLimit} strikes within ${strikeDays} days`;
	await commit(context, [
		...suspendStatements(account.id, { by: 'strikes', reason }),
		...suspensionMail(context, account, strikesMail),
		logEntry(context, '', 'suspend account', 'system', `${account.name}, ${reason}`)
	]);
}

async function lift(context: TakedownContext, account: Account): Promise<void> {
	await commit(context, [
		liftStatement(account.id),
		...suspensionMail(context, account, liftedMail),
		logEntry(context, '', 'lift suspension', 'system', account.name)
	]);
}

/**
 * Suspends after too many strikes and lifts that again when strikes go away. Admins are left out:
 * false notices could otherwise lock out the only one who can reject them.
 */
export async function syncSuspension(context: TakedownContext, userId: string): Promise<void> {
	const account = await findAccount(context.surreal, userId);
	if (!account || account.role === 'admin') return;
	const tooMany = (await countStrikes(context, userId)) >= context.rules.strikeLimit;
	if (tooMany && !account.suspended) return suspendForStrikes(context, account);
	if (!tooMany && account.suspendedBy === 'strikes') return lift(context, account);
}

function periodText(until: Date | undefined): string {
	if (!until) return 'for good';
	return `until ${formatDay(until)}`;
}

/** A moderator's decision about the account `decision.targetId`. Its holder gets the note as the reason. */
export async function suspendAccount(
	context: TakedownContext,
	decision: Decision,
	until: Date | undefined
): Promise<void> {
	const account = await requireAccount(context.surreal, decision.targetId);
	if (account.role === 'admin') throw new RequestError(403, 'Admins cannot be suspended.');
	assertAbove(decision.admin, account);
	const reason = decision.note.trim();
	if (!reason || reason.length > longestReason) {
		throw new RequestError(400, `A ban needs a reason, up to ${longestReason} characters.`);
	}
	const period = periodText(until);
	const values = {
		action: `your account is suspended ${period}:`,
		target: account.name,
		note: reason
	};
	await commit(context, [
		...suspendStatements(account.id, { by: 'moderator', until, reason }),
		...suspensionMail(context, account, decisionMail, values),
		logDecision(decision, `suspend account ${period}`, account.name)
	]);
}

/** Forgives the strikes too if they would suspend the account again. */
export async function liftSuspension(context: TakedownContext, decision: Decision): Promise<void> {
	const account = await requireAccount(context.surreal, decision.targetId);
	assertAbove(decision.admin, account);
	if (!account.suspended) throw new RequestError(409, 'This account is not suspended.');
	const statements = [
		liftStatement(account.id),
		...suspensionMail(context, account, liftedMail),
		logDecision(decision, 'lift suspension', account.name)
	];
	if ((await countStrikes(context, account.id)) >= context.rules.strikeLimit) {
		const now = context.clock();
		statements.push(surql`UPDATE ${userRecord(account.id)} SET strikesCountFrom = ${now}`);
	}
	await commit(context, statements);
}

/** Lifts the suspensions whose time is over. NONE sorts before every date, so it has to be ruled out. */
export async function liftExpiredSuspensions(context: TakedownContext): Promise<void> {
	const userIds = await queryRows<string>(
		context.surreal,
		surql`SELECT VALUE record::id(id) FROM user WHERE suspended = true
			AND suspendedUntil != NONE AND suspendedUntil <= ${context.clock()}`
	);
	for (const userId of userIds) {
		await lift(context, await requireAccount(context.surreal, userId));
	}
}
