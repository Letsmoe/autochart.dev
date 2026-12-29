import { json } from '@sveltejs/kit';
import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { parsePlaylistDetails } from '#lib/server/playlists/playlistInput.ts';
import { playlistEditor, playlistWriter } from '#lib/server/playlists/playlistRequest.ts';
import type { RequestHandler } from './$types';

export const PUT: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const user = playlistWriter(locals);
		const details = parsePlaylistDetails(await readJson(request));
		await services().playlists.change(user, params.id, details);
		return json({});
	});

export const DELETE: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = playlistEditor(locals);
		await services().playlists.delete(user, params.id);
		return json({});
	});
