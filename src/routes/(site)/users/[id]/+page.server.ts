import { error } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';
import { listLevelsOfOwner } from '#lib/server/levels/levelRecords.ts';
import { findPlayer, shownProfile } from '#lib/server/profiles/profilePage.ts';
import { playerSocial } from '#lib/server/rankings/playerRelation.ts';
import { listListedSabersOf } from '#lib/server/sabers/saberRecords.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const { surreal } = services();
	const player = await findPlayer(surreal, params.id);
	if (!player) error(404, 'There is no such player.');
	const profile = await shownProfile(surreal, player.id);
	return {
		...player,
		profile,
		social: await playerSocial(player.id, locals.user?.id),
		/** Tells the layout that the page brings a background of its own. */
		stageEnvironment: profile.stage,
		levels: await listLevelsOfOwner(surreal, player.id, true),
		sabers: await listListedSabersOf(surreal, player.id, 'saber'),
		shapes: await listListedSabersOf(surreal, player.id, 'shape')
	};
};
