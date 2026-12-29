import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { assertMayShare, parseSongRights } from '#lib/server/levels/levelInput.ts';
import { readUpload } from '#lib/server/levels/uploadRequest.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { limitChanges } from '#lib/server/sharing/sharingLimit.ts';
import { audiences, type Audience } from '#lib/shared/openLevels.ts';
import type { RequestHandler } from './$types';

function readAudience(value: unknown): Audience {
	const audience = audiences.find((known) => known === value);
	if (audience === undefined) throw new RequestError(400, 'Say who may watch.');
	return audience;
}

/** Shows the level to others. As for publishing, the owner has to state that they may share its song. */
export const POST: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const { user, form } = await readUpload(locals, request);
		const audience = readAudience(form.get('audience'));
		if (audience === 'nobody') throw new RequestError(400, 'Say who may watch.');
		const rights = parseSongRights(form);
		assertMayShare(form);
		await services().openLevels.open(user, params.id, audience, rights);
		return new Response(null, { status: 204 });
	});

/** `{ "audience": "link" }`, for a level that is open already. */
export const PATCH: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		limitChanges(user);
		const { audience } = await readJson(request);
		await services().openLevels.setAudience(user, params.id, readAudience(audience));
		return new Response(null, { status: 204 });
	});

export const DELETE: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		await services().openLevels.setAudience(user, params.id, 'nobody');
		return new Response(null, { status: 204 });
	});
