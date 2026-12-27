import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { isContentHash } from '#lib/server/storage/blobStorage.ts';
import type { RequestHandler } from './$types';

/** Whether an upload with this song file would be refused. */
export const GET: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		requireConfirmedUser(locals);
		if (!isContentHash(params.hash)) throw new RequestError(400, 'This is not the hash of a file.');
		const blocked = await services().levels.isSongRefused(params.hash);
		return json({ blocked }, { headers: { 'Cache-Control': 'private, no-store' } });
	});
