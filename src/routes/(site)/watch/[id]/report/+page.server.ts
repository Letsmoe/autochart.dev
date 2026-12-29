import { services } from '#lib/server/app.ts';
import { handled } from '#lib/server/formAction.ts';
import { parseReport } from '#lib/server/moderation/reports.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { passesTurnstile } from '#lib/server/security/turnstile.ts';
import { createOpenLevelReport } from '#lib/server/sharing/openLevelModeration.ts';
import { error } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

/** `?about=` says what the report is about, such as a comment. */
export const load: PageServerLoad = async ({ locals, params, setHeaders, url }) => {
	setHeaders({ 'X-Robots-Tag': 'noindex' });
	const level = await services().openLevels.find(params.id, locals.user);
	if (!level) error(404, 'This level is not shown any more.');
	const about = url.searchParams.get('about') || '';
	return { level: { id: level.id, title: level.title }, about };
};

async function sendReport(locals: App.Locals, id: string, form: FormData) {
	const { surreal, settings, limits, openLevels } = services();
	const level = await openLevels.watched(id, locals.user);
	const report = parseReport(form);
	if (!limits.reports.allow(locals.clientAddress)) {
		throw new RequestError(429, 'Too many reports. Try again in an hour.');
	}
	const token = form.get('cf-turnstile-response');
	if (!(await passesTurnstile(settings.turnstile, token, locals.clientAddress))) {
		throw new RequestError(400, 'The bot check failed. Reload the page and try again.');
	}
	await createOpenLevelReport(surreal, level, report, locals.user?.id);
	return { sent: true };
}

export const actions: Actions = {
	default: async ({ locals, params, request }) => {
		const form = await request.formData();
		return handled(() => sendReport(locals, params.id, form));
	}
};
