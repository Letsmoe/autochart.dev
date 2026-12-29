import { services } from '#lib/server/app.ts';
import { requireConfirmedUser, requirePageUser } from '#lib/server/auth/guards.ts';
import { handled } from '#lib/server/formAction.ts';
import {
	agreeToRankings,
	setDifficultyAdvice,
	setLevelHints,
	setMovementTraining,
	setPlayerProgress,
	setRankingCountry,
	withdrawFromRankings
} from '#lib/server/rankings/participationActions.ts';
import { formText } from '#lib/shared/formText.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const user = requirePageUser(locals, url);
	const { rankings, suggestions, activity, scoreLinks } = services();
	return {
		links: await scoreLinks.listOf(user.id),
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
	difficulty: setDifficultyAdvice,
	progress: setPlayerProgress,
	hints: setLevelHints,
	switchOffLink: ({ locals, request }) =>
		handled(async () => {
			const user = requireConfirmedUser(locals);
			const code = formText(await request.formData(), 'code');
			await services().scoreLinks.remove(user.id, code);
			return { saved: 'links' };
		}),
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
