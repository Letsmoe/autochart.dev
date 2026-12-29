import { services } from '#lib/server/app.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';

/** For everything that brings people to a level. */
export function limitChanges(user: SessionUser): void {
	if (services().limits.sharing.allow(user.id)) return;
	throw new RequestError(429, 'Too many invitations in a short time. Try again later.');
}
