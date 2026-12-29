import { kindPath } from '#lib/shared/catalogue.ts';
import { formText } from '#lib/shared/formText.ts';
import { modelKinds } from '#lib/shared/sabers.ts';
import { services } from '#lib/server/app.ts';
import { handled } from '#lib/server/formAction.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { passesTurnstile } from '#lib/server/security/turnstile.ts';
import { parseClaim, parseClaimant, subjectFromAddress } from '#lib/server/takedowns/forms.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const { settings } = services();
	const { goodFaithStatement, accuracyStatement, completenessStatement } = settings.takedownTexts;
	let subjectAddress = '';
	for (const kind of ['level', 'openLevel', ...modelKinds] as const) {
		const id = url.searchParams.get(kind);
		if (id) subjectAddress = `${settings.origin}/${kindPath(kind, id)}`;
	}
	return {
		subjectAddress,
		statements: {
			goodFaith: goodFaithStatement,
			accuracy: accuracyStatement,
			completeness: completenessStatement
		},
		confirmHours: settings.takedownRules.confirmHours
	};
};

async function send(clientAddress: string, form: FormData) {
	const { settings, limits, takedowns } = services();
	const subject = subjectFromAddress(formText(form, 'subjectAddress'));
	const submission = {
		subjectKind: subject.kind,
		levelId: subject.id,
		claimant: parseClaimant(form, clientAddress),
		claim: parseClaim(form)
	};
	const allowed =
		limits.takedownsByAddress.allow(clientAddress) &&
		limits.takedownsByEmail.allow(submission.claimant.email);
	if (!allowed) throw new RequestError(429, 'Too many notices. Try again later.');
	const token = form.get('cf-turnstile-response');
	if (!(await passesTurnstile(settings.turnstile, token, clientAddress))) {
		throw new RequestError(400, 'The bot check failed. Reload the page and try again.');
	}
	await takedowns.submit(submission);
	return { sent: true };
}

export const actions: Actions = {
	default: async ({ locals, request }) => {
		const form = await request.formData();
		return handled(() => send(locals.clientAddress, form));
	}
};
