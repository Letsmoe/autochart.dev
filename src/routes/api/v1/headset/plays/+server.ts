import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireHeadset } from '#lib/server/headsets/headsetRequest.ts';
import { recordingLimits } from '#lib/server/rankings/recording.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

const tooLarge = 'The recording is too large.';

/** The body is the recording of a finished play, see `docs/rankings.md`. */
export const POST: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const owner = await requireHeadset(locals, request);
		const { rankings, limits, activity } = services();
		if (!limits.plays.allow(owner.id)) {
			throw new RequestError(429, 'Too many plays in a short time.');
		}
		if (Number(request.headers.get('content-length')) > recordingLimits.bytes) {
			throw new RequestError(413, tooLarge);
		}
		const file = new Uint8Array(await request.arrayBuffer());
		if (file.length > recordingLimits.bytes) throw new RequestError(413, tooLarge);
		const { levelId, ...play } = await rankings.submit(owner.id, file);
		activity.record(owner.id, 'levelPlayed', { kind: 'level', id: levelId });
		return json(play, { status: 201 });
	});
