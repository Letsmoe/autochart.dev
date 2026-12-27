/** Reads the feedback form, and writes it down as an issue that cannot call anybody or load anything. */
import { feedbackKinds, feedbackLimits, type FeedbackKind } from '#lib/shared/feedback.ts';
import { RequestError } from '../requestError';

export interface Feedback {
	kind: FeedbackKind;
	title: string;
	details: string;
	/** What the visitor's browser calls itself, if they want to tell. */
	browser: string | undefined;
}

const browserLength = 300;
/** Between two characters, keeps GitHub from reading them as one thing. */
const gap = '\u200b';

function textOf(form: FormData, name: string): string {
	const value = form.get(name);
	if (typeof value !== 'string') return '';
	return value.trim();
}

function isKind(value: string): value is FeedbackKind {
	return Object.hasOwn(feedbackKinds, value);
}

export function parseFeedback(form: FormData, userAgent: string | null): Feedback {
	const kind = textOf(form, 'kind');
	const title = textOf(form, 'title').replaceAll(/\s+/g, ' ');
	const details = textOf(form, 'details');
	const { shortestTitle, titleLength, detailsLength } = feedbackLimits;
	if (!isKind(kind)) {
		throw new RequestError(400, 'Choose whether it is a suggestion or a problem.');
	}
	if (title.length < shortestTitle || title.length > titleLength) {
		throw new RequestError(400, `The title needs ${shortestTitle} to ${titleLength} characters.`);
	}
	if (details === '' || details.length > detailsLength) {
		throw new RequestError(400, `Describe it in up to ${detailsLength} characters.`);
	}
	let browser: string | undefined;
	if (form.has('tellBrowser') && userAgent !== null) {
		browser = userAgent.slice(0, browserLength);
	}
	return { kind, title, details, browser };
}

/** Without mentions, references to other issues, HTML and pictures. */
export function harmless(text: string): string {
	return text
		.replaceAll('<', '&lt;')
		.replaceAll('@', `@${gap}`)
		.replaceAll(/#(?=\d)/g, `#${gap}`)
		.replaceAll(/\bGH-(?=\d)/gi, (start) => `${start}${gap}`)
		.replaceAll('![', '!\\[')
		.replaceAll(/\b(www\.)?github\.com\//gi, 'redirect.github.com/');
}

export function issueText({ details, browser }: Feedback): string {
	const parts = [harmless(details)];
	if (browser !== undefined) {
		parts.push(`Browser: \`${browser.replaceAll('`', '')}\``);
	}
	parts.push('---', '_Sent through the form on the site._');
	return parts.join('\n\n');
}
