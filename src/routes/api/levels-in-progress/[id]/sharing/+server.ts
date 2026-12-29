import { json } from '@sveltejs/kit';
import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { sharedLevels, openLevels } = services();
		const details = await sharedLevels.details(user, params.id);
		return json({ ...details, viewing: await openLevels.viewingOf(params.id) });
	});

/** `{ "isCredited": true }`: whether somebody wants to be named on the published level. */
export const PATCH: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { isCredited } = await readJson(request);
		await services().sharedLevels.setCredited(user, params.id, isCredited === true);
		return new Response(null, { status: 204 });
	});

export const DELETE: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { sharedLevels, openLevels } = services();
		await openLevels.setAudience(user, params.id, 'nobody');
		await sharedLevels.stop(user, params.id);
		return new Response(null, { status: 204 });
	});
