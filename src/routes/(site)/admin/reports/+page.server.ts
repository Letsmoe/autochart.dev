import { adminAction, type AdminForm } from '#lib/server/admin/adminAction.ts';
import { services } from '#lib/server/app.ts';
import { requireAdmin } from '#lib/server/auth/guards.ts';
import { decideOnLevel } from '#lib/server/moderation/levelDecision.ts';
import {
	dismissReport,
	listOpenReports,
	listSettledReports,
	parsePage,
	reopenReport
} from '#lib/server/moderation/reportQueue.ts';
import { decideOnSaber } from '#lib/server/sabers/saberDecision.ts';
import type { ReportKind } from '#lib/shared/catalogue.ts';
import { formText } from '#lib/shared/formText.ts';
import { modelKinds } from '#lib/shared/sabers.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireAdmin(locals);
	const { surreal } = services();
	const showsSettled = url.searchParams.get('show') === 'settled';
	if (!showsSettled) {
		return { showsSettled, page: 0, hasMore: false, reports: await listOpenReports(surreal) };
	}
	const page = parsePage(url.searchParams);
	return { showsSettled, page, ...(await listSettledReports(surreal, page)) };
};

function kindOf(form: FormData): ReportKind {
	const kind = formText(form, 'kind');
	return modelKinds.find((known) => known === kind) || 'level';
}

function moderate({ decision, form }: AdminForm) {
	const state = formText(form, 'state');
	if (kindOf(form) === 'level') return decideOnLevel(decision, state);
	return decideOnSaber(decision, state);
}

export const actions: Actions = {
	moderate: adminAction(moderate),
	dismiss: adminAction(({ decision, form }) =>
		dismissReport(services().surreal, decision, kindOf(form))
	),
	reopen: adminAction(({ decision, form }) =>
		reopenReport(services().surreal, decision, kindOf(form))
	)
};
