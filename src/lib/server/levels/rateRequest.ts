/** A rating as it arrives in a request: validated, checked for access, rate limited and stored. */
import { services } from '#lib/server/app.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { Rating } from '#lib/shared/catalogue.ts';
import { canView } from './access';
import { findLevel } from './levelRecords';

const ratingValues: unknown[] = [1, -1, 0];

export async function applyRating(user: SessionUser, levelId: string, rating: unknown) {
	const { surreal, ratings, limits, activity } = services();
	if (!ratingValues.includes(rating)) throw new RequestError(400, 'Rate with 1, -1 or 0.');
	const level = await findLevel(surreal, levelId);
	if (!level || !canView(level, user)) throw new RequestError(404, 'There is no such level.');
	if (!limits.ratings.allow(user.id)) throw new RequestError(429, 'Slow down a little.');
	await ratings.rate(user, level, rating as Rating);
	activity.record(user.id, 'levelRated', { kind: 'level', id: levelId });
}
