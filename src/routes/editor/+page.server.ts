import { services } from '#lib/server/app.ts';
import { requirePageUser } from '#lib/server/auth/guards.ts';
import { challengeSongToMap } from '#lib/server/challenges/challengeSong.ts';
import { listLevelsOfOwner } from '#lib/server/levels/levelRecords.ts';
import { readBadge } from '#lib/server/profiles/profileRecords.ts';
import { visitorOf } from '#lib/server/visitor.ts';
import { readItemToUse } from '#lib/server/workshop/itemToUse.ts';
import { emptyBadge } from '#lib/shared/profiles.ts';
import type { PageServerLoad } from './$types';

/** `?join=` is an invitation to edit somebody's level, `?stage=` and `?pattern=` something to put into one. */
export const load: PageServerLoad = async ({ locals, url }) => {
	const { surreal, settings, sharedLevels, headsets } = services();
	const inviteToken = url.searchParams.get('join') || '';
	if (inviteToken) requirePageUser(locals, url);
	const { donationUrl, offersBasicShows } = settings;
	const user = visitorOf(locals);
	const [challengeSong, itemToUse] = await Promise.all([
		challengeSongToMap(url.searchParams.get('challenge')),
		readItemToUse(surreal, url.searchParams, locals.user)
	]);
	const settingsData = { donationUrl, offersBasicShows, challengeSong, itemToUse, inviteToken };
	if (!user) {
		return {
			userBadge: emptyBadge,
			published: [],
			invitation: undefined,
			hasHeadset: false,
			...settingsData
		};
	}
	const [userBadge, published, invitation, linked] = await Promise.all([
		readBadge(surreal, user.id),
		listLevelsOfOwner(surreal, user.id, false),
		sharedLevels.invitation(inviteToken),
		headsets.list(user.id)
	]);
	const hasHeadset = linked.length > 0;
	return { user, userBadge, published, invitation, hasHeadset, ...settingsData };
};
