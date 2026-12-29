/** The data and form actions of a shared pattern's page and of the page for reporting it. */
import { error, type RequestEvent } from '@sveltejs/kit';
import { surql } from 'surrealdb';
import { services } from '#lib/server/app.ts';
import { may, requirePermission } from '#lib/server/auth/guards.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { handled } from '#lib/server/formAction.ts';
import { parseReport } from '#lib/server/moderation/reports.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { passesTurnstile } from '#lib/server/security/turnstile.ts';
import { formText } from '#lib/shared/formText.ts';
import { concernsThemselves } from '#lib/shared/permissions.ts';
import { decideOnPattern } from './patternDecision';
import {
	canViewPattern,
	findPattern,
	patternRecord,
	toSharedPattern,
	type PatternRow
} from './patternRecords';

type PatternEvent = RequestEvent<{ id: string }>;

/** A hidden one gets the same 404 as a missing one. */
async function viewablePattern(locals: App.Locals, id: string): Promise<PatternRow> {
	const pattern = await findPattern(services().surreal, id);
	if (!pattern || !canViewPattern(pattern, locals.user)) {
		error(404, 'There is no such pattern.');
	}
	return pattern;
}

export async function loadPatternPage({ locals, params }: Pick<PatternEvent, 'locals' | 'params'>) {
	const pattern = await viewablePattern(locals, params.id);
	const { user } = locals;
	return {
		pattern: toSharedPattern(pattern),
		moderation: pattern.moderation,
		isOwner: user?.id === pattern.ownerId,
		mayModerate: may(user, 'models') && !concernsThemselves(user, pattern.ownerId)
	};
}

export async function moderatePattern({ locals, params, request }: PatternEvent) {
	const admin = requirePermission(locals, 'models');
	const form = await request.formData();
	const decision = { admin, targetId: params.id, note: formText(form, 'note') };
	return handled(async () => {
		await decideOnPattern(decision, formText(form, 'state'));
		return { saved: true };
	});
}

export async function loadReportedPattern(locals: App.Locals, id: string) {
	const { name } = await viewablePattern(locals, id);
	return { subject: { id, title: name } };
}

export async function reportPattern({ locals, params, request }: PatternEvent) {
	const form = await request.formData();
	const { surreal, settings, limits } = services();
	const pattern = await viewablePattern(locals, params.id);
	return handled(async () => {
		const report = parseReport(form);
		if (!limits.reports.allow(locals.clientAddress)) {
			throw new RequestError(429, 'Too many reports. Try again in an hour.');
		}
		const token = form.get('cf-turnstile-response');
		if (!(await passesTurnstile(settings.turnstile, token, locals.clientAddress))) {
			throw new RequestError(400, 'The bot check failed. Reload the page and try again.');
		}
		const content = {
			...report,
			pattern: patternRecord(pattern.id),
			patternTitle: pattern.name,
			reporter: locals.user && userRecord(locals.user.id)
		};
		await surreal.query(surql`CREATE patternReport CONTENT ${content}`);
		return { sent: true };
	});
}
