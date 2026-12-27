import { services } from '#lib/server/app.ts';
import { readBadge } from '#lib/server/profiles/profileRecords.ts';
import { visitorOf } from '#lib/server/visitor.ts';
import { emptyBadge } from '#lib/shared/profiles.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const { surreal, settings } = services();
	const { donationUrl, offersBasicShows } = settings;
	const user = visitorOf(locals);
	let userBadge = emptyBadge;
	if (user) userBadge = await readBadge(surreal, user.id);
	return { user, userBadge, donationUrl, offersBasicShows };
};
