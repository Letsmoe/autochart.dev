import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { playlistEditor } from '#lib/server/playlists/playlistRequest.ts';
import type { RequestHandler } from './$types';

export const PUT: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = playlistEditor(locals);
		await services().headsetPlaylists.add(user, params.id);
		return json({});
	});

export const DELETE: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = playlistEditor(locals);
		await services().headsetPlaylists.remove(user.id, params.id);
		return json({});
	});
