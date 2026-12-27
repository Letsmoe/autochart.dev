import { handled } from '#lib/server/formAction.ts';
import { editSaber, loadShapePage, moderateSaber } from '#lib/server/sabers/saberPage.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => loadShapePage(event);

export const actions: Actions = {
	edit: (event) => handled(() => editSaber(event)),
	moderate: (event) => handled(() => moderateSaber(event))
};
