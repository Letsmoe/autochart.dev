/** What signed-in visitors do with a challenge through the pages' forms and the upload of a level. */
import type { RequestEvent } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { handled } from '#lib/server/formAction.ts';
import type { LevelDetails } from '#lib/server/levels/levelInput.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RateLimiter } from '#lib/server/security/rateLimiter.ts';
import { formText } from '#lib/shared/formText.ts';
import type { Admission } from './challenges';

export function assertWithinLimit(limiter: RateLimiter, userId: string): void {
	if (limiter.allow(userId)) return;
	throw new RequestError(429, 'Too many changes. Try again in an hour.');
}

/** For an upload whose form names the challenge to enter. */
export async function admissionFor(
	userId: string,
	form: FormData,
	details: LevelDetails
): Promise<Admission | undefined> {
	const challengeId = formText(form, 'challengeId');
	if (!challengeId) return undefined;
	const { challenges, limits } = services();
	assertWithinLimit(limits.challengeEntries, userId);
	return challenges.admission(userId, challengeId, details);
}

export function voteAction({ locals, request }: RequestEvent) {
	const user = requireConfirmedUser(locals);
	return handled(async () => {
		const { challenges, limits } = services();
		assertWithinLimit(limits.challengeVotes, user.id);
		await challenges.vote(user.id, formText(await request.formData(), 'levelId'));
		return { saved: true };
	});
}

/** On the page of an own level, whose id is in the address. */
export function enterAction({ locals, request, params }: RequestEvent<{ id: string }>) {
	const user = requireConfirmedUser(locals);
	return handled(async () => {
		const { challenges, limits } = services();
		assertWithinLimit(limits.challengeEntries, user.id);
		const challengeId = formText(await request.formData(), 'challengeId');
		await challenges.enter(user.id, challengeId, params.id);
		return { saved: true };
	});
}

export function withdrawAction({ locals, request }: RequestEvent) {
	const user = requireConfirmedUser(locals);
	return handled(async () => {
		const { challenges, limits } = services();
		assertWithinLimit(limits.challengeEntries, user.id);
		await challenges.withdraw(user.id, formText(await request.formData(), 'challengeId'));
		return { saved: true };
	});
}
