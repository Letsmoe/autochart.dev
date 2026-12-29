/** The way from the server while a level is open that others edit. Connects again by itself whenever it is lost. */
import { messageOf } from './progressSong';

export interface ConnectionListener<Event> {
	/** The last revision this browser has, or -1 for none. */
	revision: () => number;
	receive: (events: Event[]) => void;
	/** Nothing arrives until the next `start`. */
	lost: () => void;
	/** For good: the level is gone, or this person may no longer see it. */
	ended: (message: string) => void;
}

const firstWaitMilliseconds = 500;
const longestWaitMilliseconds = 15_000;
/** The server sends something every 20 seconds. */
const silenceMilliseconds = 50_000;
/** What will not get better by trying again. */
export const finalStatuses = [401, 403, 404];

/** Listens to what happens in a level, whether somebody edits it or watches. */
export class EventConnection<Event extends { kind: string }> {
	private isStopped = false;
	private wait = firstWaitMilliseconds;
	private abort: AbortController | undefined;
	private wakeUp: () => void = () => {};

	constructor(
		/** With a query, to which the revision is added. */
		private readonly address: string,
		private readonly listener: ConnectionListener<Event>
	) {}

	async run(): Promise<void> {
		while (!this.isStopped) {
			try {
				await this.listen();
			} catch (failure) {
				console.warn('The connection to the others was lost', failure);
			}
			if (this.isStopped) return;
			this.listener.lost();
			await this.pause();
		}
	}

	/** Tries again at once, as when the network is back. */
	hurry(): void {
		this.wait = firstWaitMilliseconds;
		this.wakeUp();
	}

	/** Gives up a connection that no longer works, although nothing has ended it yet, and makes a new one. */
	renew(): void {
		this.abort?.abort();
	}

	stop(): void {
		this.isStopped = true;
		this.abort?.abort();
		this.wakeUp();
	}

	private pause(): Promise<void> {
		const milliseconds = this.wait * (0.5 + Math.random());
		this.wait = Math.min(longestWaitMilliseconds, this.wait * 2);
		return new Promise((resolve) => {
			const timer = setTimeout(resolve, milliseconds);
			this.wakeUp = () => {
				clearTimeout(timer);
				resolve();
			};
		});
	}

	protected end(message: string): void {
		this.stop();
		this.listener.ended(message);
	}

	private async listen(): Promise<void> {
		const abort = new AbortController();
		this.abort = abort;
		const address = `${this.address}revision=${this.listener.revision()}`;
		const response = await fetch(address, { signal: abort.signal });
		if (finalStatuses.includes(response.status)) {
			this.end(await messageOf(response));
			return;
		}
		if (!response.ok || response.body === null) throw new Error(await messageOf(response));
		this.wait = firstWaitMilliseconds;
		const reader = response.body.getReader();
		await this.readAll(reader, abort);
	}

	private async readAll(
		reader: ReadableStreamDefaultReader<Uint8Array>,
		abort: AbortController
	): Promise<void> {
		const decoder = new TextDecoder();
		let waiting: string[] = [];
		while (!this.isStopped) {
			const timer = setTimeout(() => abort.abort(), silenceMilliseconds);
			const { done, value } = await reader.read();
			clearTimeout(timer);
			if (done) return;
			const [first, ...rest] = decoder.decode(value, { stream: true }).split('\n\n');
			waiting.push(first);
			if (rest.length === 0) continue;
			const complete = [waiting.join(''), ...rest.slice(0, -1)];
			waiting = [String(rest.at(-1))];
			this.pass(complete);
		}
	}

	private pass(blocks: string[]): void {
		const events = blocks
			.filter((block) => block.startsWith('data: '))
			.map((block) => JSON.parse(block.slice('data: '.length)) as Event);
		if (events.length > 0) this.listener.receive(events);
		const last = events.at(-1);
		if (last?.kind === 'ended') this.end((last as Event & { message: string }).message);
	}
}
