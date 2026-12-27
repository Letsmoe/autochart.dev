import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { parseLevelDetails, readLevelUpload } from '#lib/server/levels/levelInput.ts';
import { readUpload } from '#lib/server/levels/uploadRequest.ts';
import type { RequestHandler } from './$types';

export const PUT: RequestHandler = ({ locals, request, params }) =>
	answer(async () => {
		const { user, form } = await readUpload(locals, request);
		const { levels, activity } = services();
		const current = await levels.ownedLevel(user, params.id);
		const details = parseLevelDetails(form, {
			title: current.title,
			description: current.description,
			tags: current.tags,
			visibility: current.visibility,
			songLicence: current.songLicence,
			songSource: current.songSource
		});
		await levels.replace(user, params.id, details, await readLevelUpload(form));
		activity.record(user.id, 'levelPublished', { kind: 'level', id: params.id });
		return json({ id: params.id });
	});

export const DELETE: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		await services().levels.delete(user, params.id);
		return new Response(null, { status: 204 });
	});
