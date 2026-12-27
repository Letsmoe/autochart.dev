import { adminAction, type AdminForm } from '#lib/server/admin/adminAction.ts';
import { services } from '#lib/server/app.ts';
import { requireAdmin } from '#lib/server/auth/guards.ts';
import { parseShortText } from '#lib/server/takedowns/forms.ts';
import { takedownQueueView } from '#lib/server/takedowns/queueView.ts';
import { formText } from '#lib/shared/formText.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireAdmin(locals);
	return { queue: await takedownQueueView(services().takedowns) };
};

function answer({ decision, form }: AdminForm) {
	const text = parseShortText(form, 'answer', 'An answer');
	const complaintId = formText(form, 'complaintId');
	return services().takedowns.answerComplaint(complaintId, text, decision.admin.name);
}

export const actions: Actions = {
	takeDown: adminAction(({ decision, form }) =>
		services().takedowns.operatorTakeDown(formText(form, 'noticeId'), decision.admin.name)
	),
	reject: adminAction(({ decision, form }) =>
		services().takedowns.operatorReject(formText(form, 'noticeId'), decision.admin.name)
	),
	answer: adminAction(answer)
};
