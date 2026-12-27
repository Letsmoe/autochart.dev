/** The data and form action of the pages for reporting a saber or a shape. */
import { error } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';
import { parseReport } from '#lib/server/moderation/reports.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { passesTurnstile } from '#lib/server/security/turnstile.ts';
import type { ModelKind } from '#lib/shared/sabers.ts';
import { viewableSaber } from './saberPage';
import { createSaberReport } from './saberReports';

export async function loadReportedModel(locals: App.Locals, id: string, kind: ModelKind) {
	try {
		const { title } = await viewableSaber(locals, id, kind);
		return { subject: { id, title } };
	} catch (failure) {
		if (failure instanceof RequestError) error(failure.status, failure.message);
		throw failure;
	}
}

export async function reportModel(locals: App.Locals, id: string, kind: ModelKind, form: FormData) {
	const { surreal, settings, limits } = services();
	const model = await viewableSaber(locals, id, kind);
	const report = parseReport(form);
	if (!limits.reports.allow(locals.clientAddress)) {
		throw new RequestError(429, 'Too many reports. Try again in an hour.');
	}
	const token = form.get('cf-turnstile-response');
	if (!(await passesTurnstile(settings.turnstile, token, locals.clientAddress))) {
		throw new RequestError(400, 'The bot check failed. Reload the page and try again.');
	}
	await createSaberReport(surreal, model, report, locals.user?.id);
	return { sent: true };
}
