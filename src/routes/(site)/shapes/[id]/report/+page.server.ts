import { handled } from '#lib/server/formAction.ts';
import { loadReportedModel, reportModel } from '#lib/server/sabers/reportPage.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, params }) =>
	loadReportedModel(locals, params.id, 'shape');

export const actions: Actions = {
	default: async ({ locals, params, request }) => {
		const form = await request.formData();
		return handled(() => reportModel(locals, params.id, 'shape', form));
	}
};
