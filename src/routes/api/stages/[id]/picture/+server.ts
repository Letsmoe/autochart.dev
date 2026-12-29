import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { findViewableStage, readPicture } from '#lib/server/stages/stageRecords.ts';
import type { RequestHandler } from './$types';

function missing(): never {
	throw new RequestError(404, 'There is no such picture.');
}

/** Who may see it changes with sharing, moderation and blocks, so no shared cache keeps it. */
export const GET: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const { surreal } = services();
		const stage = await findViewableStage(surreal, params.id, locals.user);
		if (!stage) missing();
		const picture = await readPicture(surreal, stage.id);
		if (!picture) missing();
		return new Response(new Uint8Array(picture), {
			headers: {
				'content-type': 'image/webp',
				'x-content-type-options': 'nosniff',
				'cache-control': 'private, max-age=300'
			}
		});
	});
