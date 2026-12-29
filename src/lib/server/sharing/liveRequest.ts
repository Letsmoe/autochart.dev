/** What a browser sends while it edits a shared level. */
import { RequestError } from '#lib/server/requestError.ts';
import {
	clientPattern,
	liveLimits,
	type LiveMessage,
	type Presence
} from '#lib/shared/liveEditing.ts';
import { isTree } from '#lib/sharing/json.ts';
import type { Operation } from '#lib/sharing/operations.ts';
import type { SentChange } from '#lib/sharing/session.ts';

const operationKinds = ['set', 'add', 'remove', 'order', 'values', 'tempo'];
const longestId = 200;

function refuse(): never {
	throw new RequestError(400, 'That is no change to a level.');
}

/** Other sites cannot read an answer, but they must not open connections or send changes either. */
export function assertSameOrigin(request: Request, origin: string): void {
	const sent = request.headers.get('origin');
	const site = request.headers.get('sec-fetch-site');
	const isForeign = (sent !== null && sent !== origin) || (site !== null && site !== 'same-origin');
	if (isForeign) throw new RequestError(403, 'This request comes from another site.');
}

export function readClient(value: unknown): string {
	if (typeof value !== 'string' || !clientPattern.test(value)) refuse();
	return value;
}

function isCount(value: unknown): value is number {
	return Number.isSafeInteger(value) && Number(value) >= 0;
}

function isEvents(value: unknown): boolean {
	return (
		Array.isArray(value) &&
		value.every(
			(event) =>
				isTree(event) && Number.isFinite(event.beat) && Number.isFinite(event.beatsPerMinute)
		)
	);
}

function assertTempo(value: unknown): void {
	const isTempo =
		isTree(value) &&
		Number(value.beatsPerMinute) > 0 &&
		isEvents(value.events) &&
		isTree(value.eventsOf) &&
		Object.values(value.eventsOf).every(isEvents);
	if (!isTempo) refuse();
}

function readOperation(value: unknown): Operation {
	if (!isTree(value) || !operationKinds.includes(String(value.kind))) refuse();
	if (value.kind === 'tempo') {
		assertTempo(value.to);
		return value as unknown as Operation;
	}
	const isPath = Array.isArray(value.path) && value.path.every((name) => typeof name === 'string');
	if (!isPath) refuse();
	return value as unknown as Operation;
}

function readChange(value: unknown): SentChange {
	if (!isTree(value) || !isCount(value.sequence) || !isCount(value.base)) refuse();
	if (!Array.isArray(value.operations)) refuse();
	const { sequence, base, operations } = value;
	return { sequence, base, operations: operations.map(readOperation) };
}

function readPresence(value: unknown): Presence {
	if (!isTree(value) || !Array.isArray(value.selectedIds)) refuse();
	const { difficultyId, seconds, isPlaying, selectedIds } = value;
	const areIds = [difficultyId, ...(selectedIds as unknown[])].every(
		(id) => typeof id === 'string' && id.length <= longestId
	);
	const isInSong = typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 0;
	if (!areIds || !isInSong || selectedIds.length > liveLimits.selectedIds) refuse();
	return {
		difficultyId: String(difficultyId),
		seconds,
		isPlaying: isPlaying === true,
		selectedIds: selectedIds as string[]
	};
}

export function readLiveMessage(body: Record<string, unknown>): LiveMessage {
	const message: LiveMessage = { client: readClient(body.client) };
	if (body.changes !== undefined) {
		if (!Array.isArray(body.changes)) refuse();
		message.changes = body.changes.map(readChange);
	}
	if (body.presence !== undefined) message.presence = readPresence(body.presence);
	return message;
}
