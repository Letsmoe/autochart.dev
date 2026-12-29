/** The way to the server and back while several people edit a level. */
import { livePath, type LiveEvent, type LiveMessage } from '#lib/shared/liveEditing.ts';
import { EventConnection, finalStatuses, type ConnectionListener } from './eventConnection';
import { messageOf } from './progressSong';

/** The status codes for a message that will never be taken: malformed or too large. */
const refusedStatuses = [400, 413];

/** What became of a message; `failed` is worth another try. */
export type Delivery = 'taken' | 'refused' | 'failed';

/** A message that is the last one has to be small: then it still goes out while the page is closed. */
export function sendMessage(
	levelId: string,
	message: LiveMessage,
	isLast = false
): Promise<Response> {
	return fetch(livePath(levelId), {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(message),
		keepalive: isLast
	});
}

export function deliveryOf({ ok, status }: Response): Delivery {
	if (ok) return 'taken';
	if (refusedStatuses.includes(status)) return 'refused';
	return 'failed';
}

export class LiveConnection extends EventConnection<LiveEvent> {
	constructor(
		private readonly levelId: string,
		private readonly client: string,
		listener: ConnectionListener<LiveEvent>
	) {
		super(`${livePath(levelId)}?client=${client}&`, listener);
	}

	async send(message: Omit<LiveMessage, 'client'>, isLast = false): Promise<Delivery> {
		const response = await this.sent({ client: this.client, ...message }, isLast);
		if (finalStatuses.includes(response.status)) this.end(await messageOf(response));
		return deliveryOf(response);
	}

	private async sent(message: LiveMessage, isLast: boolean): Promise<Response> {
		try {
			return await sendMessage(this.levelId, message, isLast);
		} catch (failure) {
			this.renew();
			throw failure;
		}
	}
}
