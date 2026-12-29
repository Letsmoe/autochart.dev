import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireHeadset } from '#lib/server/headsets/headsetRequest.ts';
import type { RequestHandler } from './$types';

/** What the account of a headset chose in the current challenge. */
export const GET: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const owner = await requireHeadset(locals, request);
		const { challenges } = services();
		const current = await challenges.current();
		if (!current) return json({ vote: null, ownLevelId: null });
		const vote = await challenges.voteOf(owner.id, current.id);
		const ownLevelId = await challenges.entryOf(owner.id, current.id);
		return json({ vote: vote || null, ownLevelId: ownLevelId || null });
	});
