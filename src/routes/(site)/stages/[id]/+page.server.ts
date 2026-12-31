import { loadStagePage, moderateStage } from '#lib/server/stages/stagePage.ts';
import { loadMaker, loadUsage } from '#lib/server/workshop/itemPage.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const loaded = await loadStagePage(event);
	const maker = await loadMaker(event, loaded.stage);
	return { ...loaded, maker, usage: await loadUsage(event, 'usedStages') };
};

export const actions: Actions = {
	moderate: (event) => moderateStage(event)
};
