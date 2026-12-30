/**
 * The mails of the takedown process. They are returned as statements that queue them, to be committed
 * together with the change they report.
 */
import type { BoundQuery } from 'surrealdb';
import { kindNames } from '#lib/shared/catalogue.ts';
import { messageAndMail } from '#lib/server/following/playerMessage.ts';
import type { TakedownContext } from './context';
import { composeMail, composeMessage, type MailParts } from './mails';
import { queueMail } from './outbox';
import { findAccount } from './records';
import { subjectOf } from './subjects';
import { createToken, type TokenRole } from './tokens';
import type { Notice } from './types';

type Values = Record<string, string | number>;

export function takedownLink(context: TakedownContext, notice: Notice, role: TokenRole): string {
	return `${context.origin}/takedowns/${createToken(context.secret, notice.id, role)}`;
}

export function formatDay(date: Date): string {
	return date.toISOString().slice(0, 10);
}

function mail(
	context: TakedownContext,
	event: string,
	recipient: string,
	parts: MailParts,
	values: Values
): BoundQuery {
	const now = context.clock();
	const content = composeMail(context.texts, parts, values);
	return queueMail(`${event}-${now.getTime()}`, recipient, content, now);
}

function subjectValues(notice: Notice): Values {
	return { levelTitle: notice.levelTitle, kind: kindNames[subjectOf(notice).kind] };
}

/** Nothing once the notice is so old that its sender's details are deleted. */
export function claimantMail(
	context: TakedownContext,
	notice: Notice,
	event: string,
	parts: MailParts,
	values: Values = {}
): BoundQuery[] {
	if (!notice.claimant.email) return [];
	const allValues = { ...subjectValues(notice), ...values };
	const key = `${notice.id}-${event}-claimant`;
	return [mail(context, key, notice.claimant.email, parts, allValues)];
}

/** Also a message on the site. Nothing once the account is deleted. */
export async function uploaderMail(
	context: TakedownContext,
	notice: Notice,
	event: string,
	parts: MailParts,
	values: Values = {}
): Promise<BoundQuery[]> {
	const account = await findAccount(context.surreal, notice.uploaderId);
	if (!account) return [];
	const allValues = { ...subjectValues(notice), ...values };
	const now = context.clock();
	const key = `${notice.id}-${event}-uploader-${now.getTime()}`;
	return messageAndMail(account, composeMessage(context.texts, parts, allValues), key, now);
}

/** What the texts about strikes and suspensions refer to. */
export function accountMailValues(context: TakedownContext): Values {
	return {
		limit: context.rules.strikeLimit,
		days: context.rules.strikeDays,
		contact: context.operatorEmail || 'the operator named in the terms of use'
	};
}

export function operatorMail(
	context: TakedownContext,
	notice: Notice,
	event: string
): BoundQuery[] {
	if (!context.operatorEmail) return [];
	const parts: MailParts = {
		subject: 'operatorSubject',
		paragraphs: ['operatorBody'],
		link: { label: 'Open the queue', url: `${context.origin}/admin/takedowns` }
	};
	const values = { ...subjectValues(notice), event };
	const key = `${notice.id}-operator`;
	return [mail(context, key, context.operatorEmail, parts, values)];
}
