/** Builds a mail out of the configurable takedown texts, with their placeholders filled in. */
import { textMail, type MailContent } from '#lib/server/mail/templates.ts';
import { fill, type TakedownTexts } from './texts';

type Values = Record<string, string | number>;

export interface MailParts {
	subject: keyof TakedownTexts;
	paragraphs: (keyof TakedownTexts)[];
	/** Literal paragraphs after those, already filled in. */
	extra?: string[];
	link?: { label: string; url: string };
}

export function composeMail(texts: TakedownTexts, parts: MailParts, values: Values): MailContent {
	const paragraphs = parts.paragraphs.map((key) => fill(texts[key], values));
	return textMail(
		fill(texts[parts.subject], values),
		[...paragraphs, ...(parts.extra || [])],
		parts.link
	);
}
