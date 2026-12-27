import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { parseLevelDetails, readLevelUpload } from '#lib/server/levels/levelInput.ts';
import { readUpload } from '#lib/server/levels/uploadRequest.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const { user, form } = await readUpload(locals, request);
		const details = parseLevelDetails(form);
		const id = await services().levels.publish(user, details, await readLevelUpload(form));
		return json({ id }, { status: 201 });
	});
