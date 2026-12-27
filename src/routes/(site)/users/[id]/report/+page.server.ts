import { error } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';
import { handled } from '#lib/server/formAction.ts';
import { parseReport } from '#lib/server/moderation/reports.ts';
import { findPlayer } from '#lib/server/profiles/profilePage.ts';
import { createProfileReport } from '#lib/server/profiles/profileReports.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { passesTurnstile } from '#lib/server/security/turnstile.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const player = await findPlayer(services().surreal, params.id);
	if (!player) error(404, 'There is no such player.');
	return { player };
};

async function sendReport(locals: App.Locals, id: string, form: FormData) {
	const { surreal, settings, limits } = services();
	const player = await findPlayer(surreal, id);
	if (!player) throw new RequestError(404, 'There is no such player.');
	const report = parseReport(form);
	if (!limits.reports.allow(locals.clientAddress)) {
		throw new RequestError(429, 'Too many reports. Try again in an hour.');
	}
	const token = form.get('cf-turnstile-response');
	if (!(await passesTurnstile(settings.turnstile, token, locals.clientAddress))) {
		throw new RequestError(400, 'The bot check failed. Reload the page and try again.');
	}
	await createProfileReport(surreal, player, report, locals.user?.id);
	return { sent: true };
}

export const actions: Actions = {
	default: async ({ locals, params, request }) => {
		const form = await request.formData();
		return handled(() => sendReport(locals, params.id, form));
	}
};
