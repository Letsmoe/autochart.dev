/** The mail that tells an uploader why a moderator restricted a level. */
import { surql } from 'surrealdb';
import { queryFirst, type Queryable } from '#lib/server/db/client.ts';
import { levelRecord } from '#lib/server/levels/levelRecords.ts';
import type { MailContent } from '#lib/server/mail/templates.ts';
import { composeMail } from '#lib/server/takedowns/mails.ts';
import type { TakedownTexts } from '#lib/server/takedowns/texts.ts';

export interface Restriction {
	action: string;
	note: string;
}

export interface Statement {
	recipient: string;
	content: MailContent;
}

interface Target {
	email: string;
	target: string;
}

export async function ownerOfLevel(database: Queryable, levelId: string) {
	return queryFirst<Target>(
		database,
		surql`SELECT owner.email AS email, title AS target FROM ${levelRecord(levelId)}`
	);
}

/** The statement of reasons owed to whoever a moderator restricts (DSA art. 17). */
export function statementOfReasons(
	texts: TakedownTexts,
	target: Target,
	restriction: Restriction,
	contact: string
): Statement {
	const values = {
		action: restriction.action,
		target: target.target,
		note: restriction.note || 'it breaks the terms of use',
		contact: contact || 'the operator named in the terms of use'
	};
	const parts = {
		subject: 'moderationSubject' as const,
		paragraphs: ['moderationBody' as const, 'moderationRedress' as const]
	};
	return { recipient: target.email, content: composeMail(texts, parts, values) };
}
