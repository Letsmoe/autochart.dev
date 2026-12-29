/** The data and form actions of a shared stage's page and of the page for reporting it. */
import { error, type RequestEvent } from '@sveltejs/kit';
import { surql } from 'surrealdb';
import { services } from '#lib/server/app.ts';
import { may, requirePermission } from '#lib/server/auth/guards.ts';
import { handled } from '#lib/server/formAction.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { parseReport } from '#lib/server/moderation/reports.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { passesTurnstile } from '#lib/server/security/turnstile.ts';
import { formText } from '#lib/shared/formText.ts';
import { concernsThemselves } from '#lib/shared/permissions.ts';
import { decideOnStage } from './stageDecision';
import { findViewableStage, stageRecord, toSummary, type StageRow } from './stageRecords';

type StageEvent = RequestEvent<{ id: string }>;

/** A hidden one gets the same 404 as a missing one. */
async function viewableStage(locals: App.Locals, id: string): Promise<StageRow> {
	const stage = await findViewableStage(services().surreal, id, locals.user);
	if (!stage) {
		error(404, 'There is no such stage.');
	}
	return stage;
}

export async function loadStagePage({ locals, params }: Pick<StageEvent, 'locals' | 'params'>) {
	const stage = await viewableStage(locals, params.id);
	const { user } = locals;
	return {
		stage: toSummary(stage),
		content: stage.content,
		isOwner: user?.id === stage.ownerId,
		mayModerate: may(user, 'models') && !concernsThemselves(user, stage.ownerId)
	};
}

export async function moderateStage({ locals, params, request }: StageEvent) {
	const admin = requirePermission(locals, 'models');
	const form = await request.formData();
	const decision = { admin, targetId: params.id, note: formText(form, 'note') };
	return handled(async () => {
		await decideOnStage(decision, formText(form, 'state'));
		return { saved: true };
	});
}

export async function loadReportedStage(locals: App.Locals, id: string) {
	const { name } = await viewableStage(locals, id);
	return { subject: { id, title: name } };
}

export async function reportStage({ locals, params, request }: StageEvent) {
	const form = await request.formData();
	const { surreal, settings, limits } = services();
	const stage = await viewableStage(locals, params.id);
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
			stage: stageRecord(stage.id),
			stageTitle: stage.name,
			reporter: locals.user && userRecord(locals.user.id)
		};
		await surreal.query(surql`CREATE stageReport CONTENT ${content}`);
		return { sent: true };
	});
}
