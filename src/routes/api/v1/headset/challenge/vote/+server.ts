import { json } from '@sveltejs/kit';
import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { assertWithinLimit } from '#lib/server/challenges/challengeActions.ts';
import { requireHeadset } from '#lib/server/headsets/headsetRequest.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const owner = await requireHeadset(locals, request);
		const { challenges, limits } = services();
		assertWithinLimit(limits.challengeVotes, owner.id);
		const levelId = String((await readJson(request)).levelId);
		await challenges.vote(owner.id, levelId);
		return json({ vote: levelId });
	});
