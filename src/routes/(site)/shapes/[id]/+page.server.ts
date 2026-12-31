import { handled } from '#lib/server/formAction.ts';
import { editSaber, loadShapePage, moderateSaber } from '#lib/server/sabers/saberPage.ts';
import { loadMaker, loadUsage } from '#lib/server/workshop/itemPage.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const loaded = await loadShapePage(event);
	const maker = await loadMaker(event, loaded.shape);
	return { ...loaded, maker, usage: await loadUsage(event, 'usedShapes') };
};

export const actions: Actions = {
	edit: (event) => handled(() => editSaber(event)),
	moderate: (event) => handled(() => moderateSaber(event))
};
