import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireHeadset } from '#lib/server/headsets/headsetRequest.ts';
import { findPublicLevel } from '#lib/server/levels/publicApi.ts';
import type { RequestHandler } from './$types';

/** For the mod: the link that was last sent to the account's headsets, with its level, or null. */
export const GET: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const owner = await requireHeadset(locals, request);
		const { scoreLinks, surreal, settings } = services();
		const headers = { 'Cache-Control': 'private, no-store' };
		const sent = await scoreLinks.sentTo(owner.id);
		const level = sent && (await findPublicLevel(surreal, sent.dare.levelId, settings.origin));
		if (!sent || !level) return json({ sent: null }, { headers });
		return json({ sent: { ...sent.dare, sentAt: sent.sentAt, level } }, { headers });
	});
