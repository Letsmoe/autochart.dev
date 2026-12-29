import { services } from '#lib/server/app.ts';
import { requirePageUser } from '#lib/server/auth/guards.ts';
import { readBadges } from '#lib/server/profiles/profileRecords.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const user = requirePageUser(locals, url);
	const { friends, suggestions, surreal } = services();
	const [lists, suggested] = await Promise.all([
		friends.lists(user.id),
		suggestions.suggest(user.id)
	]);
	const people = [
		...lists.friends,
		...lists.received,
		...lists.sent,
		...lists.blocked,
		...suggested
	];
	const badges = await readBadges(
		surreal,
		people.map(({ id }) => id)
	);
	return { lists, suggested, badges };
};
