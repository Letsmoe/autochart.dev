import { services } from '#lib/server/app.ts';
import { requireConfirmedUser, requirePageUser } from '#lib/server/auth/guards.ts';
import { handled } from '#lib/server/formAction.ts';
import {
	agreeToRankings,
	setMovementTraining,
	setRankingCountry,
	withdrawFromRankings
} from '#lib/server/rankings/participationActions.ts';
import { formText } from '#lib/shared/formText.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const user = requirePageUser(locals, url);
	const { rankings, suggestions, activity } = services();
	return {
		participation: await rankings.participation(user.id),
		isSuggested: await suggestions.isShown(user.id),
		objectsToActivity: await activity.hasObjected(user.id)
	};
};

export const actions: Actions = {
	agree: agreeToRankings,
	withdraw: withdrawFromRankings,
	country: setRankingCountry,
	training: setMovementTraining,
	suggestions: ({ locals, request }) =>
		handled(async () => {
			const user = requireConfirmedUser(locals);
			const isShown = formText(await request.formData(), 'isSuggested') === 'yes';
			await services().suggestions.setShown(user.id, isShown);
			return { saved: 'suggestions' };
		}),
	activity: ({ locals, request }) =>
		handled(async () => {
			const user = requireConfirmedUser(locals);
			const objects = formText(await request.formData(), 'objects') === 'yes';
			await services().activity.setObjection(user.id, objects);
			return { saved: 'activity' };
		})
};
