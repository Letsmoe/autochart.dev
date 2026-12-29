import { loadPatternPage, moderatePattern } from '#lib/server/patterns/patternPage.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => loadPatternPage(event);

export const actions: Actions = {
	moderate: (event) => moderatePattern(event)
};
