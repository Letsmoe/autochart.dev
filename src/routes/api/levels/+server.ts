import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { admissionFor } from '#lib/server/challenges/challengeActions.ts';
import { parseLevelDetails, readLevelUpload } from '#lib/server/levels/levelInput.ts';
import { readUpload } from '#lib/server/levels/uploadRequest.ts';
import { formText } from '#lib/shared/formText.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const { user, form } = await readUpload(locals, request);
		const details = parseLevelDetails(form);
		const { levels, sharedLevels, openLevels, activity } = services();
		const admission = await admissionFor(user.id, form, details);
		const progressId = formText(form, 'progressId');
		const upload = await readLevelUpload(form);
		const id = await levels.publish(user, details, upload, admission, progressId);
		if (progressId) await sharedLevels.creditOn(user, id, progressId);
		await openLevels.finish(id);
		activity.record(user.id, 'levelPublished', { kind: 'level', id });
		return json({ id }, { status: 201 });
	});
