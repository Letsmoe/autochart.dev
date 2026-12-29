import { json } from '@sveltejs/kit';
import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { playlistEditor } from '#lib/server/playlists/playlistRequest.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

export const PUT: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = playlistEditor(locals);
		await services().playlists.addLevel(user, params.id, params.levelId);
		return json({});
	});

export const DELETE: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = playlistEditor(locals);
		await services().playlists.removeLevel(user, params.id, params.levelId);
		return json({});
	});

/** Moves the level one place: `{ "offset": -1 }` or `{ "offset": 1 }`. */
export const POST: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const user = playlistEditor(locals);
		const { offset } = await readJson(request);
		if (offset !== 1 && offset !== -1) throw new RequestError(400, 'offset has to be 1 or -1.');
		await services().playlists.moveLevel(user, params.id, params.levelId, offset);
		return json({});
	});
