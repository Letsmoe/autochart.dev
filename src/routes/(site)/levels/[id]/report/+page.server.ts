import { services } from '#lib/server/app.ts';
import { handled } from '#lib/server/formAction.ts';
import { viewableLevel } from '#lib/server/levels/viewableLevel.ts';
import { createReport, parseReport } from '#lib/server/moderation/reports.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { passesTurnstile } from '#lib/server/security/turnstile.ts';
import { error } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	try {
		const level = await viewableLevel(locals, params.id);
		return { level: { id: level.id, title: level.title } };
	} catch (failure) {
		if (failure instanceof RequestError) error(failure.status, failure.message);
		throw failure;
	}
};

async function sendReport(locals: App.Locals, id: string, form: FormData) {
	const { surreal, settings, limits } = services();
	const level = await viewableLevel(locals, id);
	const report = parseReport(form);
	if (!limits.reports.allow(locals.clientAddress)) {
		throw new RequestError(429, 'Too many reports. Try again in an hour.');
	}
	const token = form.get('cf-turnstile-response');
	if (!(await passesTurnstile(settings.turnstile, token, locals.clientAddress))) {
		throw new RequestError(400, 'The bot check failed. Reload the page and try again.');
	}
	await createReport(surreal, level, report, locals.user?.id);
	return { sent: true };
}

export const actions: Actions = {
	default: async ({ locals, params, request }) => {
		const form = await request.formData();
		return handled(() => sendReport(locals, params.id, form));
	}
};
