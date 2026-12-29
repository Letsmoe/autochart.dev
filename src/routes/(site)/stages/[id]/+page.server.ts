import { loadStagePage, moderateStage } from '#lib/server/stages/stagePage.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => loadStagePage(event);

export const actions: Actions = {
	moderate: (event) => moderateStage(event)
};
