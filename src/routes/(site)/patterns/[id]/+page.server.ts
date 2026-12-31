import { loadPatternPage, moderatePattern } from '#lib/server/patterns/patternPage.ts';
import { loadMaker, loadUsage } from '#lib/server/workshop/itemPage.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const loaded = await loadPatternPage(event);
	const maker = await loadMaker(event, loaded.pattern);
	return { ...loaded, maker, usage: await loadUsage(event, 'usedPatterns') };
};

export const actions: Actions = {
	moderate: (event) => moderatePattern(event)
};
