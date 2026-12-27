import { services } from '#lib/server/app.ts';
import type { FeedbackIssues } from '#lib/server/feedback/feedbackIssues.ts';
import { parseFeedback } from '#lib/server/feedback/feedbackInput.ts';
import { handled } from '#lib/server/formAction.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { passesTurnstile } from '#lib/server/security/turnstile.ts';
import { error } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

function feedbackIssues(): FeedbackIssues {
	const { feedback } = services();
	if (feedback === undefined) error(404, 'There is no feedback form here.');
	return feedback;
}

export const load: PageServerLoad = async () => ({ entries: await feedbackIssues().list() });

async function sendFeedback(locals: App.Locals, form: FormData, userAgent: string | null) {
	const { settings, limits } = services();
	const issues = feedbackIssues();
	const feedback = parseFeedback(form, userAgent);
	if (!limits.feedback.allow(locals.clientAddress)) {
		throw new RequestError(429, 'That is a lot of feedback. Try again in an hour.');
	}
	const token = form.get('cf-turnstile-response');
	if (!(await passesTurnstile(settings.turnstile, token, locals.clientAddress))) {
		throw new RequestError(400, 'The bot check failed. Reload the page and try again.');
	}
	return { address: await issues.create(feedback), kind: feedback.kind };
}

export const actions: Actions = {
	default: async ({ locals, request }) => {
		const form = await request.formData();
		return handled(() => sendFeedback(locals, form, request.headers.get('user-agent')));
	}
};
