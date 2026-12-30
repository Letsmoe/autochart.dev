/** Messages from the review page to a player or mapper, which arrive as a notification on the site. */
import type { Surreal } from 'surrealdb';
import type { AdminForm } from '#lib/server/admin/adminAction.ts';
import type { Notifications } from '#lib/server/following/notifications.ts';
import { logDecision } from '#lib/server/moderation/moderation.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { formText } from '#lib/shared/formText.ts';
import { messageLength } from '#lib/shared/rankings/moderatorMessages.ts';
import type { Rankings } from './rankings';

interface MessageServices {
	surreal: Surreal;
	rankings: Rankings;
	notifications: Notifications;
}

/** Sends the field `message` about the entry `decision.targetId`, and nothing if it is empty. */
export async function sendModeratorMessage(
	{ surreal, rankings, notifications }: MessageServices,
	{ decision, form }: AdminForm
): Promise<void> {
	const text = formText(form, 'message').trim();
	if (text === '') return;
	if (text.length > messageLength) {
		throw new RequestError(400, `A message has at most ${messageLength} characters.`);
	}
	const { userId, levelId, label } = await rankings.addresseeOf(decision);
	await notifications.sendMessage(userId, { text, levelId });
	await surreal.query(logDecision({ ...decision, note: text }, 'send message', label));
}
