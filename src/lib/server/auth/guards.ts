/** The signed-in user of a request and what routes require of them. */
import { error, redirect } from '@sveltejs/kit';

export interface SessionUser {
	id: string;
	name: string;
	email: string;
	emailVerified: boolean;
	role: string;
	suspended: boolean;
}

/** For API routes: answers with an error. */
export function requireConfirmedUser(locals: App.Locals): SessionUser {
	const { user } = locals;
	if (!user) error(401, 'Sign in first.');
	if (!user.emailVerified) error(403, 'Confirm your mail address first.');
	if (user.suspended) error(403, 'This account is suspended.');
	return user;
}

/** For pages: leads to the sign-in page. */
export function requirePageUser(locals: App.Locals, url: URL): SessionUser {
	if (!locals.user) {
		redirect(303, `/sign-in?next=${encodeURIComponent(url.pathname + url.search)}`);
	}
	return requireConfirmedUser(locals);
}

export function isAdmin(user: SessionUser | undefined): boolean {
	if (!user) return false;
	return user.role === 'admin' && !user.suspended;
}

/** Answers 404, so the moderation pages do not show that they exist. */
export function requireAdmin(locals: App.Locals): SessionUser {
	const { user } = locals;
	if (!user || !isAdmin(user)) error(404, 'Not found');
	return user;
}
