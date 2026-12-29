import { error, redirect } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser, type SessionUser } from '#lib/server/auth/guards.ts';
import { handled } from '#lib/server/formAction.ts';
import { findLevel, toCard } from '#lib/server/levels/levelRecords.ts';
import { readBadge } from '#lib/server/profiles/profileRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { ScoreDare } from '#lib/shared/rankings/scoreLinks.ts';
import type { Actions, PageServerLoad } from './$types';

const missing = 'There is no such link.';

/** What the visitor can do with the link. */
async function visitorOf(dare: ScoreDare, user: SessionUser | undefined) {
	const { headsets, friends } = services();
	if (!user) return { isOwner: false, hasHeadset: false, relation: undefined };
	const linked = await headsets.list(user.id);
	const isOwner = user.id === dare.playerId;
	let relation;
	if (!isOwner) relation = await friends.relation(user.id, dare.playerId);
	return { isOwner, hasHeadset: linked.length > 0, relation };
}

export const load: PageServerLoad = async ({ locals, params }) => {
	const { scoreLinks, surreal, settings } = services();
	const dare = await scoreLinks.find(params.code, locals.user?.id);
	const level = dare && (await findLevel(surreal, dare.levelId));
	if (!dare || !level) error(404, missing);
	return {
		dare,
		level: toCard(level),
		badge: await readBadge(surreal, dare.playerId),
		beaters: await scoreLinks.beatenBy(dare.code, locals.user?.id),
		visitor: await visitorOf(dare, locals.user),
		origin: settings.origin
	};
};

export const actions: Actions = {
	send: ({ locals, params }) =>
		handled(async () => {
			const user = requireConfirmedUser(locals);
			const { headsets, scoreLinks, limits } = services();
			if (!limits.scoreLinks.allow(user.id)) {
				throw new RequestError(429, 'That was a lot at once. Try again in an hour.');
			}
			const linked = await headsets.list(user.id);
			if (linked.length === 0) throw new RequestError(409, 'Link a headset first.');
			await scoreLinks.send(user.id, params.code);
			return { sent: true };
		}),
	switchOff: ({ locals, params }) =>
		handled(async () => {
			const user = requireConfirmedUser(locals);
			await services().scoreLinks.remove(user.id, params.code);
			redirect(303, '/settings/rankings');
		})
};
