/** Server-sent events: an answer that goes on, and that proxies pass on at once. */
import type { LiveEvent } from '#lib/shared/liveEditing.ts';
import type { ViewerEvent } from '#lib/shared/openLevels.ts';

export interface EventSink {
	send: (event: LiveEvent) => void;
	/** Encoded events, which may be shared between answers. */
	write: (chunk: Uint8Array) => void;
	close: () => void;
}

/** Cloudflare ends answers that are silent for 100 seconds. */
const heartbeatMilliseconds = 20_000;
/** Then the browser connects again, which checks its session anew. */
const longestMilliseconds = 15 * 60_000;
/** What may wait for a slow connection. */
const mostWaitingBytes = 40_000_000;

const encoder = new TextEncoder();
const heartbeatChunk = encoder.encode(':\n\n');

export function encodedEvents(events: (LiveEvent | ViewerEvent)[]): Uint8Array {
	return encoder.encode(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(''));
}

/** `open` gets what to send events with, and returns what is to be done at the end. */
export function eventStream(open: (sink: EventSink) => () => void): Response {
	let finish = () => {};
	const stream = new ReadableStream<Uint8Array>(
		{
			start(controller) {
				let isOpen = true;
				let ended = () => {};
				const close = () => {
					if (!isOpen) return;
					finish();
					controller.close();
				};
				const write = (chunk: Uint8Array) => {
					if (!isOpen) return;
					controller.enqueue(chunk);
					if (Number(controller.desiredSize) < -mostWaitingBytes) close();
				};
				const heartbeat = setInterval(() => write(heartbeatChunk), heartbeatMilliseconds);
				const end = setTimeout(close, longestMilliseconds);
				finish = () => {
					if (!isOpen) return;
					isOpen = false;
					clearInterval(heartbeat);
					clearTimeout(end);
					ended();
				};
				ended = open({ send: (event) => write(encodedEvents([event])), write, close });
			},
			cancel: () => finish()
		},
		new ByteLengthQueuingStrategy({ highWaterMark: 0 })
	);
	return new Response(stream, {
		headers: { 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' }
	});
}
