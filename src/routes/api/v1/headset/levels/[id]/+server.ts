import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireHeadset } from '#lib/server/headsets/headsetRequest.ts';
import { fileResponse } from '#lib/server/levels/fileResponse.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { revisionHeader } from '#lib/shared/levelsInProgress.ts';
import type { RequestHandler } from './$types';

/** The zip of the level with its song. */
export const GET: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const owner = await requireHeadset(locals, request);
		const { archive, revision } = await services().headsetLevels.archive(owner, params.id);
		return fileResponse(archive, 'application/zip', {
			'Cache-Control': 'private, no-store',
			[revisionHeader]: String(revision)
		});
	});

/** The body is the zip with the song. `basedOn` in the address is 0 for a new level. */
export const POST: RequestHandler = ({ locals, params, request, url }) =>
	answer(async () => {
		const owner = await requireHeadset(locals, request);
		const { headsetLevels, limits } = services();
		if (!limits.headsetSongs.allow(owner.id)) {
			throw new RequestError(429, 'Too many songs in a short time. Try again in an hour.');
		}
		const archive = new Uint8Array(await request.arrayBuffer());
		const basedOn = Number(url.searchParams.get('basedOn') || Number.NaN);
		const revision = await headsetLevels.save(owner, params.id, basedOn, archive);
		return json({ revision });
	});
