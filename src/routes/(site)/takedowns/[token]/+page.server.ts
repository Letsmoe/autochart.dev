import { error, type RequestEvent } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';
import { handled } from '#lib/server/formAction.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { parseCounterNotice, parseShortText } from '#lib/server/takedowns/forms.ts';
import { subjectOf } from '#lib/server/takedowns/subjects.ts';
import type { Actions, PageServerLoad } from './$types';

async function openLink(token: string) {
	try {
		return await services().takedowns.open(token);
	} catch (failure) {
		if (failure instanceof RequestError) error(failure.status, failure.message);
		throw failure;
	}
}

export const load: PageServerLoad = async ({ params, setHeaders }) => {
	setHeaders({ 'Cache-Control': 'private, no-store' });
	const { notice, role } = await openLink(params.token);
	const { settings, takedowns } = services();
	const { mistakeStatement, jurisdictionStatement } = settings.takedownTexts;
	return {
		role,
		options: takedowns.options(notice, role),
		notice: {
			kind: subjectOf(notice).kind,
			levelTitle: notice.levelTitle,
			status: notice.status,
			claimantName: notice.claimant.organisation || notice.claimant.name,
			work: notice.claim.work,
			reason: notice.claim.reason
		},
		statements: { mistake: mistakeStatement, jurisdiction: jurisdictionStatement }
	};
};

type Act = (token: string, form: FormData) => Promise<unknown>;

/** Runs one step of the process and says what happened. */
function action(done: string, act: Act) {
	return async ({ params, request }: RequestEvent) => {
		const form = await request.formData();
		return handled(async () => {
			await act(String(params.token), form);
			return { done };
		});
	};
}

export const actions: Actions = {
	confirm: action('Your notice is confirmed. We sent you a mail about what happens now.', (token) =>
		services().takedowns.confirm(token)
	),
	withdraw: action('Your notice is withdrawn.', (token) => services().takedowns.withdraw(token)),
	court: action('Your report is recorded, and nothing returns for now.', (token, form) =>
		services().takedowns.reportCourtAction(token, parseShortText(form, 'court', 'The court'))
	),
	counter: action('Your counter-notice was sent to the sender of the notice.', (token, form) =>
		services().takedowns.counter(token, parseCounterNotice(form))
	),
	complain: action('Your objection is recorded. A person will answer by mail.', (token, form) =>
		services().takedowns.complain(token, parseShortText(form, 'objection', 'Your objection'))
	)
};
