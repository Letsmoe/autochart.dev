/** The signed-in user of a request and what routes require of them. */
import { error, redirect } from '@sveltejs/kit';
import { RequestError } from '#lib/server/requestError.ts';
import {
	concernsThemselves,
	holdsPermission,
	isOutOfReach,
	isStaff,
	type Permission
} from '#lib/shared/permissions.ts';

export interface SessionUser {
	id: string;
	name: string;
	email: string;
	emailVerified: boolean;
	role: string;
	suspended: boolean;
	/** Of a moderator. */
	permissions?: Permission[];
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

/** Whether an admin or moderator has this right. */
export function may(user: SessionUser | undefined, permission: Permission): boolean {
	if (!user || user.suspended) return false;
	return holdsPermission(user, permission);
}

/** Answers 404, so the moderation pages do not show that they exist. */
export function requireAdmin(locals: App.Locals): SessionUser {
	const { user } = locals;
	if (!user || !isAdmin(user)) error(404, 'Not found');
	return user;
}

/** Like `requireAdmin`, for one right. */
export function requirePermission(locals: App.Locals, permission: Permission): SessionUser {
	const { user } = locals;
	if (!user || !may(user, permission)) error(404, 'Not found');
	return user;
}

/** Like `requireAdmin`, also for moderators. */
export function requireStaff(locals: App.Locals): SessionUser {
	const { user } = locals;
	if (!user || user.suspended || !isStaff(user)) error(404, 'Not found');
	return user;
}

export function assertMay(user: SessionUser, permission: Permission): void {
	if (may(user, permission)) return;
	throw new RequestError(403, 'You do not have the right to do that.');
}

export function assertAdmin(user: SessionUser): void {
	if (isAdmin(user)) return;
	throw new RequestError(403, 'Only full admins can do that.');
}

export function assertImpartial(moderator: SessionUser, ownerId: string | undefined): void {
	if (!concernsThemselves(moderator, ownerId)) return;
	throw new RequestError(403, 'Somebody else has to decide on what is yours.');
}

export function assertAbove(moderator: SessionUser, account: { id: string; role: string }): void {
	if (!isOutOfReach(moderator, account)) return;
	throw new RequestError(403, 'Only full admins can do that to staff or to yourself.');
}
