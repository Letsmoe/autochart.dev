import { loadReportedPattern, reportPattern } from '#lib/server/patterns/patternPage.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, params }) => loadReportedPattern(locals, params.id);

export const actions: Actions = {
	default: (event) => reportPattern(event)
};
