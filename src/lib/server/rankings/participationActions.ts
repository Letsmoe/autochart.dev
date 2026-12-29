/** The form actions with which players agree to the rankings, training, suggestions, progress and level hints, take that back and set their country. */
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
		const { rankings } = services();
		await rankings.agree(user.id, Number(formText(form, 'version')));
		await rankings.setTraining(user.id, formText(form, 'allowsTraining') === 'yes');
		await rankings.setHints(user.id, formText(form, 'allowsHints') === 'yes');
		return { participation: 'agreed' };
	});
}

export function setMovementTraining({ locals, request }: RequestEvent) {
	return handled(async () => {
		const user = requireConfirmedUser(locals);
		const isAllowed = formText(await request.formData(), 'allowsTraining') === 'yes';
		await services().rankings.setTraining(user.id, isAllowed);
		return { participation: 'saved' };
	});
}

export function setDifficultyAdvice({ locals, request }: RequestEvent) {
	return handled(async () => {
		const user = requireConfirmedUser(locals);
		const isAllowed = formText(await request.formData(), 'allowsDifficultyAdvice') === 'yes';
		await services().rankings.setDifficultyAdvice(user.id, isAllowed);
		return { participation: 'saved' };
	});
}

export function setPlayerProgress({ locals, request }: RequestEvent) {
	return handled(async () => {
		const user = requireConfirmedUser(locals);
		const isAllowed = formText(await request.formData(), 'allowsProgress') === 'yes';
		await services().rankings.setProgress(user.id, isAllowed);
		return { participation: 'saved' };
	});
}

export function setLevelHints({ locals, request }: RequestEvent) {
	return handled(async () => {
		const user = requireConfirmedUser(locals);
		const isAllowed = formText(await request.formData(), 'allowsHints') === 'yes';
		await services().rankings.setHints(user.id, isAllowed);
		return { participation: 'saved' };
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
