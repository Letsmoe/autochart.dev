import { error } from '@sveltejs/kit';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { formText } from '#lib/shared/formText.ts';
import { services } from '#lib/server/app.ts';
import { listLevelsOfOwner } from '#lib/server/levels/levelRecords.ts';
import { findPlayer, shownProfile } from '#lib/server/profiles/profilePage.ts';
import { playerSocial } from '#lib/server/rankings/playerRelation.ts';
import { listListedSabersOf } from '#lib/server/sabers/saberRecords.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const { surreal, badges, follows } = services();
	const player = await findPlayer(surreal, params.id);
	if (!player) error(404, 'There is no such player.');
	const profile = await shownProfile(surreal, player.id);
	return {
		...player,
		profile,
		follow: await follows.state(player.id, locals.user?.id),
		social: await playerSocial(player.id, locals.user?.id),
		badges: await badges.shelfOf(player.id, locals.user?.id),
		/** Tells the layout that the page brings a background of its own. */
		stageEnvironment: profile.stage,
		levels: await listLevelsOfOwner(surreal, player.id, true),
		playlists: await services().playlists.listPublicOf(player.id),
		sabers: await listListedSabersOf(surreal, player.id, 'saber'),
		shapes: await listListedSabersOf(surreal, player.id, 'shape')
	};
};

export const actions: Actions = {
	/** Always about the own badges, whoever's page the form was on. */
	showBadges: async ({ locals, request }) => {
		const user = requireConfirmedUser(locals);
		const form = await request.formData();
		await services().badges.setHidden(user.id, formText(form, 'isShown') !== 'yes');
	}
};
