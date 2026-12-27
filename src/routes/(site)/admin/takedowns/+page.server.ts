import { adminAction, type AdminForm } from '#lib/server/admin/adminAction.ts';
import { services } from '#lib/server/app.ts';
import { assertImpartial, requirePermission } from '#lib/server/auth/guards.ts';
import { parseShortText } from '#lib/server/takedowns/forms.ts';
import { takedownQueueView } from '#lib/server/takedowns/queueView.ts';
import { formText } from '#lib/shared/formText.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requirePermission(locals, 'takedowns');
	return { queue: await takedownQueueView(services().takedowns) };
};

async function takeDown({ decision, form }: AdminForm) {
	const noticeId = formText(form, 'noticeId');
	const { takedowns } = services();
	assertImpartial(decision.admin, await takedowns.uploaderOf(noticeId));
	return takedowns.operatorTakeDown(noticeId, decision.admin.name);
}

async function reject({ decision, form }: AdminForm) {
	const noticeId = formText(form, 'noticeId');
	const { takedowns } = services();
	assertImpartial(decision.admin, await takedowns.uploaderOf(noticeId));
	return takedowns.operatorReject(noticeId, decision.admin.name);
}

async function answer({ decision, form }: AdminForm) {
	const text = parseShortText(form, 'answer', 'An answer');
	const complaintId = formText(form, 'complaintId');
	const { takedowns } = services();
	assertImpartial(decision.admin, await takedowns.uploaderOfComplaint(complaintId));
	return takedowns.answerComplaint(complaintId, text, decision.admin.name);
}

export const actions: Actions = {
	takeDown: adminAction('takedowns', takeDown),
	reject: adminAction('takedowns', reject),
	answer: adminAction('takedowns', answer)
};
