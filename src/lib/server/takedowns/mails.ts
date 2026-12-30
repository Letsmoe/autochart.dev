/** Builds mails and messages out of the configurable takedown texts, with their placeholders filled in. */
import { mailOf, type MailContent, type Message } from '#lib/server/mail/templates.ts';
import { fill, type TakedownTexts } from './texts';

type Values = Record<string, string | number>;

export interface MailParts {
	subject: keyof TakedownTexts;
	paragraphs: (keyof TakedownTexts)[];
	/** Literal paragraphs after those, already filled in. */
	extra?: string[];
	link?: { label: string; url: string };
}

export function composeMessage(texts: TakedownTexts, parts: MailParts, values: Values): Message {
	const paragraphs = parts.paragraphs.map((key) => fill(texts[key], values));
	return {
		subject: fill(texts[parts.subject], values),
		paragraphs: [...paragraphs, ...(parts.extra || [])],
		action: parts.link
	};
}

export function composeMail(texts: TakedownTexts, parts: MailParts, values: Values): MailContent {
	return mailOf(composeMessage(texts, parts, values));
}
