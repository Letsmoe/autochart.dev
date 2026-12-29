import { json } from '@sveltejs/kit';
import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { parsePlaylistDetails } from '#lib/server/playlists/playlistInput.ts';
import { playlistWriter } from '#lib/server/playlists/playlistRequest.ts';
import type { RequestHandler } from './$types';

/** The account's own playlists, and which of them hold the level `level`. */
export const GET: RequestHandler = ({ locals, url }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const levelId = url.searchParams.get('level') || '';
		return json(await services().playlists.choices(user.id, levelId));
	});

export const POST: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const user = playlistWriter(locals);
		const details = parsePlaylistDetails(await readJson(request));
		const id = await services().playlists.create(user, details);
		return json({ id }, { status: 201 });
	});
