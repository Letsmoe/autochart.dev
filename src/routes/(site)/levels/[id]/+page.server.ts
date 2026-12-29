import { enterAction, withdrawAction } from '#lib/server/challenges/challengeActions.ts';
import { entryChoice } from '#lib/server/challenges/entryChoice.ts';
import { handled } from '#lib/server/formAction.ts';
import { editLevel, loadLevelPage, moderateLevel } from '#lib/server/levels/levelPage.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => ({
	...(await loadLevelPage(event)),
	challengeEntry: await entryChoice(event.locals.user, event.params.id)
});

export const actions: Actions = {
	edit: (event) => handled(() => editLevel(event)),
	enterChallenge: enterAction,
	withdrawFromChallenge: withdrawAction,
	moderate: (event) => handled(() => moderateLevel(event))
};
