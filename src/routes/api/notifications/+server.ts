import { json } from '@sveltejs/kit';
import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

function idFrom(value: unknown): string | undefined {
	if (value === undefined) return undefined;
	if (typeof value !== 'string') throw new RequestError(400, 'There is no such notification.');
	return value;
}

/** The numbers in the header, or with `list` the one on the bell and the notifications. */
export const GET: RequestHandler = ({ locals, url }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { notifications, friends } = services();
		const unreadCount = await notifications.unreadCount(user.id);
		if (!url.searchParams.has('list')) {
			return json({ unreadCount, requestCount: await friends.countReceived(user.id) });
		}
		return json({ unreadCount, entries: await notifications.list(user.id) });
	});

/** Marks the notification in `id` as read, or all of them without one. */
export const POST: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { id } = await readJson(request);
		const { notifications, limits } = services();
		if (!limits.notificationReads.allow(user.id)) {
			throw new RequestError(429, 'That was a lot at once. Try again in an hour.');
		}
		await notifications.markRead(user.id, idFrom(id));
		return json({ unreadCount: await notifications.unreadCount(user.id) });
	});
