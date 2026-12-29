import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { isAdmin } from '#lib/server/auth/guards.ts';
import { findChallenge } from '#lib/server/challenges/challengeRecords.ts';
import { fileResponse } from '#lib/server/levels/fileResponse.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { blockedSongMessage, blockedSongStatus } from '#lib/shared/blockedSongs.ts';
import type { RequestHandler } from './$types';

/** The song to map. It is secret until the challenge starts. */
export const GET: RequestHandler = ({ params, locals }) =>
	answer(async () => {
		const { surreal, storage, levels, challenges, limits } = services();
		if (!limits.modApi.allow(locals.clientAddress)) {
			throw new RequestError(429, 'Too many requests.');
		}
		const challenge = await findChallenge(surreal, params.id);
		const isHidden = !challenge || challenges.phaseOf(challenge) === 'upcoming';
		if (!challenge || (isHidden && !isAdmin(locals.user))) {
			throw new RequestError(404, 'There is no such challenge.');
		}
		if (await levels.isRecordingRefused(challenge.fingerprint)) {
			throw new RequestError(blockedSongStatus, blockedSongMessage);
		}
		return fileResponse(await storage.get(challenge.songHash), 'application/octet-stream', {
			'Cache-Control': 'private, max-age=3600'
		});
	});
