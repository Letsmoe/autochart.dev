import { services } from '#lib/server/app.ts';
import { publicChallenge } from '#lib/server/challenges/challengeViews.ts';
import { publicJson, tooManyRequests } from '#lib/server/levels/publicApiResponse.ts';
import type { RequestHandler } from './$types';

/** The order of the entries changes from hour to hour, so that none stays first. */
function hourSeed(): string {
	return String(Math.floor(Date.now() / 3_600_000));
}

export const GET: RequestHandler = async ({ locals }) => {
	const refusal = tooManyRequests(locals.clientAddress);
	if (refusal) return refusal;
	const current = await services().challenges.current();
	if (!current) return publicJson({ challenge: null });
	return publicJson({ challenge: await publicChallenge(current, hourSeed()) });
};
