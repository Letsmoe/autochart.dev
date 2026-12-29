import { loadReportedStage, reportStage } from '#lib/server/stages/stagePage.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, params }) => loadReportedStage(locals, params.id);

export const actions: Actions = {
	default: (event) => reportStage(event)
};
