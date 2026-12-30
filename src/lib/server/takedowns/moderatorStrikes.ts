/** Strikes a moderator gives an account or takes back. */
import { RecordId, surql, type BoundQuery } from 'surrealdb';
import { assertAbove } from '#lib/server/auth/guards.ts';
import { queryFirst } from '#lib/server/db/client.ts';
import { messageAndMail } from '#lib/server/following/playerMessage.ts';
import { logDecision, type Decision } from '#lib/server/moderation/moderation.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { commit, type TakedownContext } from './context';
import { composeMessage, type MailParts } from './mails';
import { accountMailValues } from './notifications';
import { requireAccount, type Account } from './records';
import { countStrikes, listStrikes, type StrikeRow } from './strikes';
import { syncSuspension } from './suspension';

const longestReason = 1000;

const givenMail: MailParts = {
	subject: 'strikeSubject',
	paragraphs: ['strikeBody', 'strikeRule', 'moderationRedress']
};
const revokedMail: MailParts = {
	subject: 'strikeRevokedSubject',
	paragraphs: ['strikeRevokedBody']
};

/** `number` is how many strikes count after the change. */
function strikeMail(
	context: TakedownContext,
	account: Account,
	parts: MailParts,
	{ id, reason, number }: { id: string; reason: string; number: number }
): BoundQuery[] {
	const values = { ...accountMailValues(context), reason, number };
	const message = composeMessage(context.texts, parts, values);
	return messageAndMail(account, message, `strike-${id}-${parts.subject}`, context.clock());
}

/** Gives the account `decision.targetId` a strike, with the note as its reason. */
export async function giveStrike(context: TakedownContext, decision: Decision): Promise<void> {
	const { targetId: userId, admin } = decision;
	const account = await requireAccount(context.surreal, userId);
	if (account.role === 'admin') throw new RequestError(403, 'Admins cannot get strikes.');
	assertAbove(admin, account);
	const reason = decision.note.trim();
	if (!reason || reason.length > longestReason) {
		throw new RequestError(400, `A strike needs a reason, up to ${longestReason} characters.`);
	}
	const id = crypto.randomUUID().replaceAll('-', '');
	const strike = { userId, reason, givenBy: admin.id, createdAt: context.clock() };
	const number = (await countStrikes(context, userId)) + 1;
	await commit(context, [
		surql`CREATE ${new RecordId('strike', id)} CONTENT ${strike}`,
		...strikeMail(context, account, givenMail, { id, reason, number }),
		logDecision(decision, 'give strike', account.name)
	]);
	await syncSuspension(context, userId);
}

/** Takes the strike `decision.targetId` back. */
export async function revokeStrike(context: TakedownContext, decision: Decision): Promise<void> {
	const { targetId: id } = decision;
	const record = new RecordId('strike', id);
	const strike = await queryFirst<StrikeRow>(context.surreal, surql`SELECT * FROM ${record}`);
	if (!strike || strike.revokedAt) {
		throw new RequestError(409, 'There is no such strike to take back.');
	}
	const { userId, reason } = strike;
	const account = await requireAccount(context.surreal, userId);
	assertAbove(decision.admin, account);
	const strikes = await listStrikes(context, userId);
	const number = strikes.filter((other) => other.counts && other.id !== id).length;
	await commit(context, [
		surql`UPDATE ${record} SET revokedAt = ${context.clock()}`,
		...strikeMail(context, account, revokedMail, { id, reason, number }),
		logDecision({ ...decision, targetId: userId }, 'take strike back', account.name)
	]);
	await syncSuspension(context, userId);
}
