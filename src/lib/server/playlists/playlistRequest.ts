/** What the routes that change playlists share. */
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser, type SessionUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RateLimiter } from '#lib/server/security/rateLimiter.ts';

function allowedUser(locals: App.Locals, limit: RateLimiter): SessionUser {
	const user = requireConfirmedUser(locals);
	if (!limit.allow(user.id)) {
		throw new RequestError(429, 'That was a lot of changes. Try again later.');
	}
	return user;
}

/** For writing titles and descriptions. */
export function playlistWriter(locals: App.Locals): SessionUser {
	return allowedUser(locals, services().limits.playlistTexts);
}

export function playlistEditor(locals: App.Locals): SessionUser {
	return allowedUser(locals, services().limits.playlistChanges);
}
