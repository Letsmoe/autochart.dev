import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { admissionFor } from '#lib/server/challenges/challengeActions.ts';
import { parseLevelDetails, readLevelUpload } from '#lib/server/levels/levelInput.ts';
import { readUpload } from '#lib/server/levels/uploadRequest.ts';
import { formText } from '#lib/shared/formText.ts';
import type { RequestHandler } from './$types';

export const PUT: RequestHandler = ({ locals, request, params }) =>
	answer(async () => {
		const { user, form } = await readUpload(locals, request);
		const { levels, sharedLevels, openLevels, activity } = services();
		const current = await levels.ownedLevel(user, params.id);
		const details = parseLevelDetails(form, {
			title: current.title,
			description: current.description,
			tags: current.tags,
			visibility: current.visibility,
			remixAllowed: current.remixAllowed,
			songLicence: current.songLicence,
			songSource: current.songSource
		});
		const admission = await admissionFor(user.id, form, details);
		const progressId = formText(form, 'progressId');
		const upload = await readLevelUpload(form);
		await levels.replace(user, params.id, details, upload, admission, progressId);
		if (progressId) await sharedLevels.creditOn(user, params.id, progressId);
		await openLevels.finish(params.id);
		activity.record(user.id, 'levelPublished', { kind: 'level', id: params.id });
		return json({ id: params.id });
	});

export const DELETE: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		await services().levels.delete(user, params.id);
		return new Response(null, { status: 204 });
	});
