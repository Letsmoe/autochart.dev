/** Tells the owner of something why a moderator restricted it. */
import { surql, type Surreal } from 'surrealdb';
import { queryFirst, type Queryable } from '#lib/server/db/client.ts';
import {
	asPlayerMessage,
	messageStatement,
	type Player
} from '#lib/server/following/playerMessage.ts';
import { levelRecord } from '#lib/server/levels/levelRecords.ts';
import type { Mailer } from '#lib/server/mail/mailer.ts';
import { mailOf } from '#lib/server/mail/templates.ts';
import { composeMessage } from '#lib/server/takedowns/mails.ts';
import type { TakedownTexts } from '#lib/server/takedowns/texts.ts';

export interface Restriction {
	action: string;
	note: string;
}

/** Whose it is, and what it is called. */
export interface RestrictedOwner extends Player {
	target: string;
}

interface StatementServices {
	surreal: Surreal;
	mailer: Pick<Mailer, 'send'>;
	settings: { takedownTexts: TakedownTexts; operator: { email: string } };
}

export async function ownerOfLevel(database: Queryable, levelId: string) {
	return queryFirst<RestrictedOwner>(
		database,
		surql`SELECT record::id(owner) AS id, owner.email AS email, title AS target
			FROM ${levelRecord(levelId)}`
	);
}

/** The statement of reasons owed to whoever a moderator restricts (DSA art. 17). */
export async function tellOwner(
	{ surreal, mailer, settings }: StatementServices,
	owner: RestrictedOwner,
	restriction: Restriction
): Promise<void> {
	const values = {
		action: restriction.action,
		target: owner.target,
		note: restriction.note || 'it breaks the terms of use',
		contact: settings.operator.email || 'the operator named in the terms of use'
	};
	const parts = {
		subject: 'moderationSubject' as const,
		paragraphs: ['moderationBody' as const, 'moderationRedress' as const]
	};
	const message = composeMessage(settings.takedownTexts, parts, values);
	await surreal.query(messageStatement(owner.id, asPlayerMessage(message), new Date()));
	mailer.send(owner.email, mailOf(message));
}
