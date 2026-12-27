import { services } from '#lib/server/app.ts';
import { listLevelsOfOwner } from '#lib/server/levels/levelRecords.ts';
import { readBadge } from '#lib/server/profiles/profileRecords.ts';
import { visitorOf } from '#lib/server/visitor.ts';
import { emptyBadge } from '#lib/shared/profiles.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const { surreal, settings } = services();
	const { donationUrl, offersBasicShows } = settings;
	const user = visitorOf(locals);
	if (!user) return { userBadge: emptyBadge, published: [], donationUrl, offersBasicShows };
	const [userBadge, published] = await Promise.all([
		readBadge(surreal, user.id),
		listLevelsOfOwner(surreal, user.id, false)
	]);
	return { user, userBadge, published, donationUrl, offersBasicShows };
};
