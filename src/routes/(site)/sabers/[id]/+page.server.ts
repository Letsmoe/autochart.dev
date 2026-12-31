import { handled } from '#lib/server/formAction.ts';
import { editSaber, loadSaberPage, moderateSaber } from '#lib/server/sabers/saberPage.ts';
import { loadMaker, loadUsage } from '#lib/server/workshop/itemPage.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const loaded = await loadSaberPage(event);
	const usage = await loadUsage(event, 'usedSabers');
	if (!loaded.saber) return { ...loaded, maker: undefined, usage };
	return { ...loaded, maker: await loadMaker(event, loaded.saber), usage };
};

export const actions: Actions = {
	edit: (event) => handled(() => editSaber(event)),
	moderate: (event) => handled(() => moderateSaber(event))
};
