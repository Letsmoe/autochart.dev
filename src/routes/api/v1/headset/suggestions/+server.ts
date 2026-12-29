import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireHeadset } from '#lib/server/headsets/headsetRequest.ts';
import { headsetSuggestions } from '#lib/server/rankings/headsetSuggestions.ts';
import type { RequestHandler } from './$types';

/** Levels for the skill of the headset's account. */
export const GET: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const owner = await requireHeadset(locals, request);
		const { surreal, settings } = services();
		return json(await headsetSuggestions(surreal, owner.id, settings.origin));
	});
