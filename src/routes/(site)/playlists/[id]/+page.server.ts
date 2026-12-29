import { error, type RequestEvent } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';
import { may, requirePermission } from '#lib/server/auth/guards.ts';
import { handled } from '#lib/server/formAction.ts';
import { decideOnPlaylist } from '#lib/server/playlists/playlistDecision.ts';
import {
	canViewPlaylist,
	findPlaylist,
	toPlaylistCards
} from '#lib/server/playlists/playlistRecords.ts';
import { concernsThemselves } from '#lib/shared/permissions.ts';
import { formText } from '#lib/shared/formText.ts';
import type { Actions, PageServerLoad } from './$types';

async function headsetState(locals: App.Locals, playlistId: string) {
	const { headsets, headsetPlaylists } = services();
	const { user } = locals;
	if (!user) return { hasHeadset: false, onHeadset: false };
	return {
		hasHeadset: (await headsets.list(user.id)).length > 0,
		onHeadset: await headsetPlaylists.has(user.id, playlistId)
	};
}

export const load: PageServerLoad = async ({ locals, params }) => {
	const { surreal, playlists } = services();
	const playlist = await findPlaylist(surreal, params.id);
	if (!playlist || !canViewPlaylist(playlist, locals.user)) {
		error(404, 'There is no such playlist.');
	}
	const [card] = await toPlaylistCards(surreal, [playlist]);
	return {
		playlist: card,
		entries: await playlists.entries(playlist, locals.user),
		isOwner: locals.user?.id === playlist.ownerId,
		mayModerate:
			may(locals.user, 'playlists') && !concernsThemselves(locals.user, playlist.ownerId),
		...(await headsetState(locals, playlist.id))
	};
};

async function moderate({ locals, params, request }: RequestEvent<{ id: string }>) {
	const admin = requirePermission(locals, 'playlists');
	const form = await request.formData();
	const decision = { admin, targetId: params.id, note: formText(form, 'note') };
	return handled(async () => {
		await decideOnPlaylist(decision, formText(form, 'state'));
		return { saved: true };
	});
}

export const actions: Actions = { moderate };
