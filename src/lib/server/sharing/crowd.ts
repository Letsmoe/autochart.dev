/**
 * Those who watch a level while others edit it. What happens is gathered for a moment and encoded once for all
 * of them, so that they cost the editors next to nothing however many they are.
 */
import { createHash, randomUUID } from 'node:crypto';
import type { PresentPerson } from '#lib/shared/liveEditing.ts';
import type { ViewerEvent, WatchedPerson } from '#lib/shared/openLevels.ts';
import type { ConfirmedChange } from '#lib/sharing/session.ts';
import { encodedEvents } from './eventStream';

export interface Viewer {
	/** Accounts whose comments this viewer does not get, because one of them blocked the other. */
	blocked: ReadonlySet<string>;
	write: (chunk: Uint8Array) => void;
	close: () => void;
}

interface Surroundings {
	people: () => WatchedPerson[];
	/** Tells the editors how many are watching. */
	tellCount: (count: number) => void;
}

const gatheringMilliseconds = 250;
const secret = randomUUID();

/** Not the client itself, with which an editor could be impersonated. */
function aliasOf(client: string): string {
	return createHash('sha256')
		.update(secret + client)
		.digest('hex')
		.slice(0, 16);
}

/** Without accounts, selections and the names of those who did not agree to be named. */
export function seenByViewers(
	people: PresentPerson[],
	named: ReadonlySet<string>
): WatchedPerson[] {
	return people.map(({ client, userId, name, color, difficultyId, seconds, isPlaying }) => {
		const person = { client: aliasOf(client), name: 'Mapper', color };
		if (named.has(userId)) person.name = name;
		return { ...person, difficultyId, seconds, isPlaying };
	});
}

export class Crowd {
	private readonly viewers = new Set<Viewer>();
	private changes: ConfirmedChange[] = [];
	private hasNewPeople = false;
	private toldCount = 0;
	private timer: NodeJS.Timeout | undefined;

	constructor(private readonly surroundings: Surroundings) {}

	get size(): number {
		return this.viewers.size;
	}

	/** `chunks` is what the viewer needs to begin with. */
	enter(viewer: Viewer, chunks: Uint8Array[]): void {
		this.viewers.add(viewer);
		chunks.forEach((chunk) => viewer.write(chunk));
		viewer.write(encodedEvents([{ kind: 'people', people: this.surroundings.people() }]));
		this.gather();
	}

	leave(viewer: Viewer): void {
		if (this.viewers.delete(viewer)) this.gather();
	}

	addChange(change: ConfirmedChange): void {
		if (this.size === 0) return;
		this.changes.push(change);
		this.gather();
	}

	updatePeople(): void {
		if (this.size === 0) return;
		this.hasNewPeople = true;
		this.gather();
	}

	/** Sends something that is by an account to all but those who should not see it. */
	sendOf(authorId: string, event: ViewerEvent): void {
		const chunk = encodedEvents([event]);
		for (const viewer of this.viewers) {
			if (!viewer.blocked.has(authorId)) viewer.write(chunk);
		}
	}

	end(message: string): void {
		this.sendToAll(encodedEvents([{ kind: 'ended', message }]));
		this.closeAll();
	}

	closeAll(): void {
		[...this.viewers].forEach((viewer) => viewer.close());
	}

	private gather(): void {
		if (this.timer !== undefined) return;
		this.timer = setTimeout(() => this.sendGathered(), gatheringMilliseconds);
		this.timer.unref();
	}

	private sendGathered(): void {
		this.timer = undefined;
		if (this.size !== this.toldCount) {
			this.toldCount = this.size;
			this.surroundings.tellCount(this.size);
		}
		const events: ViewerEvent[] = this.changes.map((change) => ({ kind: 'change', change }));
		if (this.hasNewPeople) events.push({ kind: 'people', people: this.surroundings.people() });
		this.changes = [];
		this.hasNewPeople = false;
		if (events.length > 0) this.sendToAll(encodedEvents(events));
	}

	private sendToAll(chunk: Uint8Array): void {
		[...this.viewers].forEach((viewer) => viewer.write(chunk));
	}
}
