import { services } from '#lib/server/app.ts';
import { requirePageUser } from '#lib/server/auth/guards.ts';
import { challengeSongToMap } from '#lib/server/challenges/challengeSong.ts';
import { listLevelsOfOwner } from '#lib/server/levels/levelRecords.ts';
import { readBadge } from '#lib/server/profiles/profileRecords.ts';
import { visitorOf } from '#lib/server/visitor.ts';
import { emptyBadge } from '#lib/shared/profiles.ts';
import type { PageServerLoad } from './$types';

/** `?join=` is an invitation to edit somebody's level. */
export const load: PageServerLoad = async ({ locals, url }) => {
	const { surreal, settings, sharedLevels } = services();
	const inviteToken = url.searchParams.get('join') || '';
	if (inviteToken) requirePageUser(locals, url);
	const { donationUrl, offersBasicShows } = settings;
	const user = visitorOf(locals);
	const challengeSong = await challengeSongToMap(url.searchParams.get('challenge'));
	const settingsData = { donationUrl, offersBasicShows, challengeSong, inviteToken };
	if (!user) {
		return { userBadge: emptyBadge, published: [], invitation: undefined, ...settingsData };
	}
	const [userBadge, published, invitation] = await Promise.all([
		readBadge(surreal, user.id),
		listLevelsOfOwner(surreal, user.id, false),
		sharedLevels.invitation(inviteToken)
	]);
	return { user, userBadge, published, invitation, ...settingsData };
};
