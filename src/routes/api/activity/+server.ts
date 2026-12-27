import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { browserActions } from '#lib/shared/activity.ts';
import type { RequestHandler } from './$types';

/** What only the browser of a signed-in account knows, see `activityLog.ts`. */
export const POST: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const { action: name } = await readJson(request);
		const action = browserActions.find((known) => known === name);
		if (!action) throw new RequestError(400, 'There is no such action.');
		const { activity, limits } = services();
		if (locals.user && limits.activity.allow(locals.user.id)) {
			activity.record(locals.user.id, action);
		}
		return new Response(null, { status: 204 });
	});
