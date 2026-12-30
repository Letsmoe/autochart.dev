/**
 * The one way the site and its moderators write to a player: a message among the notifications. What the terms
 * promise by mail, or has to reach somebody who cannot sign in, goes out as a mail besides.
 */
import { surql, type BoundQuery } from 'surrealdb';
import { levelRecord, userRecord } from '#lib/server/levels/levelRecords.ts';
import { mailOf, type Message } from '#lib/server/mail/templates.ts';
import { queueMail } from '#lib/server/takedowns/outbox.ts';

export interface PlayerMessage {
	title?: string;
	text: string;
	/** What it is about. */
	levelId?: string;
	/** On this site. */
	link?: { label: string; path: string };
}

export interface Player {
	id: string;
	email: string;
}

/** To be run or committed together with what it reports. */
export function messageStatement(
	userId: string,
	{ title, text, levelId, link }: PlayerMessage,
	now: Date
): BoundQuery {
	const levels = [];
	if (levelId !== undefined) levels.push(levelRecord(levelId));
	const notification = {
		user: userRecord(userId),
		kind: 'message',
		title,
		text,
		link,
		levels,
		createdAt: now,
		updatedAt: now
	};
	return surql`CREATE notification CONTENT ${notification}`;
}

/** The same words as in a mail, with its link inside the site. */
export function asPlayerMessage({ subject, paragraphs, action }: Message): PlayerMessage {
	const message = { title: subject, text: paragraphs.join('\n\n') };
	if (action === undefined) return message;
	return { ...message, link: { label: action.label, path: new URL(action.url).pathname } };
}

/** `key` keeps the mail from going out twice. */
export function messageAndMail(
	player: Player,
	message: Message,
	key: string,
	now: Date
): BoundQuery[] {
	return [
		messageStatement(player.id, asPlayerMessage(message), now),
		queueMail(key, player.email, mailOf(message), now)
	];
}
