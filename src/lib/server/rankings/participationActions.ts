/** The form actions with which players agree to the rankings, take that back and set their country. */
import type { RequestEvent } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { handled } from '#lib/server/formAction.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { formText } from '#lib/shared/formText.ts';

export function agreeToRankings({ locals, request }: RequestEvent) {
	return handled(async () => {
		const user = requireConfirmedUser(locals);
		const form = await request.formData();
		if (formText(form, 'agrees') !== 'yes') {
			throw new RequestError(400, 'Tick the box to take part.');
		}
		await services().rankings.agree(user.id, Number(formText(form, 'version')));
		return { participation: 'agreed' };
	});
}

export function withdrawFromRankings({ locals }: RequestEvent) {
	return handled(async () => {
		await services().rankings.withdraw(requireConfirmedUser(locals).id);
		return { participation: 'withdrawn' };
	});
}

export function setRankingCountry({ locals, request }: RequestEvent) {
	return handled(async () => {
		const user = requireConfirmedUser(locals);
		const form = await request.formData();
		await services().rankings.setCountry(user.id, formText(form, 'country'));
		return { participation: 'saved' };
	});
}
