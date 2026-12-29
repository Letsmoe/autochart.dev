import { json } from '@sveltejs/kit';
import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireHeadset } from '#lib/server/headsets/headsetRequest.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

/** What the headset calls an action, and what `Friends` calls it. */
const headsetActions = {
	add: 'request',
	accept: 'accept',
	decline: 'refuse',
	remove: 'remove'
} as const;

function isHeadsetAction(name: unknown): name is keyof typeof headsetActions {
	return typeof name === 'string' && Object.hasOwn(headsetActions, name);
}

/** A friend's recent plays, and those that beat the owner's. */
export const GET: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const owner = await requireHeadset(locals, request);
		const plays = await services().headsetFriends.recentPlays(owner.id, params.id);
		return json(plays, { headers: { 'Cache-Control': 'private, no-store' } });
	});

/** What to do about the player in the address. Answers with how the two then stand. */
export const POST: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const owner = await requireHeadset(locals, request);
		const { action: name } = await readJson(request);
		if (!isHeadsetAction(name)) throw new RequestError(400, 'There is no such action.');
		const { friends, limits } = services();
		let limiter = limits.friendChanges;
		if (name === 'add') limiter = limits.friendRequests;
		if (!limiter.allow(owner.id)) {
			throw new RequestError(429, 'That was a lot at once. Try again in an hour.');
		}
		await friends[headsetActions[name]](owner.id, params.id);
		return json({ relation: await friends.relation(owner.id, params.id) });
	});
