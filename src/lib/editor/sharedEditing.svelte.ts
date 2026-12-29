/**
 * Editing a level that others edit too: takes the place of the history, sends one's own changes to the server
 * and takes over those of the others.
 */
import { showToast } from '#lib/components/ui/index.ts';
import { LevelError } from '#lib/level/errors.ts';
import type { Level } from '#lib/level/index.ts';
import type {
	LiveEvent,
	Presence,
	PresentPerson,
	SharingDetails
} from '#lib/shared/liveEditing.ts';
import { progressPath } from '#lib/shared/levelsInProgress.ts';
import { bytesOf } from '#lib/sharing/base64.ts';
import { SharedHistory } from '#lib/sharing/history.ts';
import type { Operation } from '#lib/sharing/operations.ts';
import { SharedSession, type SentChange } from '#lib/sharing/session.ts';
import {
	applyOperations,
	changeBetween,
	sharedFormOf,
	sharedTempo,
	unpackLevel,
	type LevelChange,
	type SharedLevel
} from '#lib/sharing/sharedLevel.ts';
import type { LevelHistory } from './history';
import { LevelComments } from './levelComments.svelte';
import { LiveConnection } from './liveConnection';
import { loadSharing } from './sharingRequests';
import { gridEvents, type Grid } from './tempoGrid';
import { keepUnsent } from './unsentChanges';

export type SharingStatus = 'saving' | 'offline' | 'saved';

/** What one drag does meanwhile goes to the others as one change. */
const gatherMilliseconds = 100;
/** Between two messages that only say where one is. */
const presenceMilliseconds = 300;
const retryMilliseconds = 2000;
const longestFinishMilliseconds = 4000;
/** Browsers send no more than 64 kB while a page is closed. */
const lastMessageCharacters = 60_000;
const messageCharacters = 5_000_000;
const longestOpeningMilliseconds = 30_000;
/** What does not touch the level. */
const kindsAboutPeople: LiveEvent['kind'][] = [
	'people',
	'presence',
	'sharing',
	'viewers',
	'comment',
	'commentGone'
];

/** What was done last and is not yet a change of its own. */
interface Pending {
	from: SharedLevel;
	joinKey: string;
	level: Level;
	/** Already known for another grid. */
	change?: LevelChange;
}

interface Start {
	details: SharingDetails;
	userId: string;
	levelId: string;
	song: Uint8Array | undefined;
}

function pause(milliseconds: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function unpackedLevel(content: string, song?: Uint8Array): Promise<SharedLevel> {
	const compressed = new Blob([bytesOf(content) as BlobPart]).stream();
	const text = await new Response(compressed.pipeThrough(new DecompressionStream('gzip'))).text();
	return unpackLevel(JSON.parse(text), song);
}

export class SharedEditing implements LevelHistory<Level> {
	readonly client = crypto.randomUUID().replaceAll('-', '');
	/** Everybody who has the level open, also oneself. */
	people = $state.raw<PresentPerson[]>([]);
	details = $state.raw<SharingDetails>() as SharingDetails;
	/** How many are watching. */
	viewerCount = $state(0);
	readonly comments: LevelComments;
	/** Why the level can no longer be edited here. */
	endedMessage = $state('');
	private isConnected = $state(false);
	private isUnsaved = $state(false);
	readonly status: SharingStatus = $derived.by(() => {
		if (!this.isConnected) return 'offline';
		if (this.isUnsaved) return 'saving';
		return 'saved';
	});

	private readonly connection: LiveConnection;
	private readonly history = new SharedHistory();
	private session: SharedSession | undefined;
	private pending: Pending | undefined;
	private timer: ReturnType<typeof setTimeout> | undefined;
	private sentSequence = 0;
	private isSending = false;
	private presence: Presence | undefined;
	/** Everything from the start of a connection until the browser is up to date. */
	private arriving: LiveEvent[] | undefined;
	private receiving: Promise<void> = Promise.resolve();
	private keeping: Promise<void> = Promise.resolve();
	private show: (level: Level) => void = () => {};
	private started: () => void = () => {};

	private constructor(private readonly start: Start) {
		this.details = start.details;
		this.comments = new LevelComments(`${progressPath}/${encodeURIComponent(start.levelId)}`);
		this.connection = new LiveConnection(start.levelId, this.client, {
			revision: () => this.revision,
			receive: (events) => this.receive(events),
			lost: () => (this.isConnected = false),
			ended: (message) => (this.endedMessage = message)
		});
	}

	/** Resolves once the level is there. */
	static async open(start: Start): Promise<SharedEditing> {
		const editing = new SharedEditing(start);
		const opened = new Promise<void>((resolve) => (editing.started = resolve));
		const connected = editing.connection.run();
		await Promise.race([opened, connected, pause(longestOpeningMilliseconds)]);
		if (editing.session === undefined) {
			editing.stop();
			throw new Error(editing.endedMessage || 'This level could not be opened.');
		}
		return editing;
	}

	private get revision(): number {
		if (this.session === undefined) return -1;
		return this.session.revision;
	}

	private get opened(): SharedSession {
		return this.session as SharedSession;
	}

	get level(): Level {
		return this.opened.view.level;
	}

	get isOwner(): boolean {
		return this.details.role === 'owner';
	}

	/** The others, also oneself in another window. */
	get others(): PresentPerson[] {
		return this.people.filter(({ client }) => client !== this.client);
	}

	/** `show` is called with every state that somebody else's work leads to. */
	follow(show: (level: Level) => void): void {
		this.show = show;
	}

	get canUndo(): boolean {
		return this.history.canUndo || this.pending !== undefined;
	}

	get canRedo(): boolean {
		return this.history.canRedo && this.pending === undefined;
	}

	push(level: Level, joinKey = ''): Level {
		const shown = this.pending?.level || this.level;
		if (level === shown) return level;
		if (this.pending === undefined || this.pending.joinKey !== joinKey || joinKey === '') {
			this.flush();
			this.pending = { from: this.opened.view, joinKey, level };
		}
		this.pending.level = level;
		if (joinKey === '') {
			this.flush();
			return this.level;
		}
		this.schedule();
		return level;
	}

	/** Goes on from the grid before the last ones of the same drag, so that nothing is rounded twice. */
	setGrid(grid: Grid): Level {
		if (this.pending?.joinKey !== 'grid') this.flush();
		const from = this.pending?.from || this.opened.view;
		const to = { beatsPerMinute: grid.beatsPerMinute, events: gridEvents(grid), eventsOf: {} };
		const operations: Operation[] = [{ kind: 'tempo', to, was: sharedTempo(from) }];
		const shared = applyOperations(from, operations);
		const { level } = shared;
		this.pending = { from, joinKey: 'grid', level, change: { operations, shared } };
		this.schedule();
		return level;
	}

	undo(): Level {
		this.flush();
		return this.take(this.history.undo(this.opened.view));
	}

	redo(): Level {
		this.flush();
		return this.take(this.history.redo(this.opened.view));
	}

	private take(operations: Operation[]): Level {
		if (operations.length > 0) {
			this.opened.add(operations, applyOperations(this.opened.view, operations));
			this.schedule();
		}
		return this.level;
	}

	carriedOver(from: Level, next: Level): Level {
		this.flush();
		const former = sharedFormOf(from);
		if (former === undefined) {
			throw new LevelError('The level was changed meanwhile. Try it again.');
		}
		const { operations } = changeBetween(former, next);
		return applyOperations(this.opened.view, operations).level;
	}

	/** Makes a change of what was done last. */
	private flush(): void {
		const { pending } = this;
		if (pending === undefined) return;
		this.pending = undefined;
		const change = pending.change || changeBetween(pending.from, pending.level);
		this.history.push(change.operations, pending.joinKey);
		this.opened.add(change.operations, change.shared);
		this.schedule();
	}

	private schedule(): void {
		this.isUnsaved = true;
		if (this.timer !== undefined) return;
		this.timer = setTimeout(() => {
			this.timer = undefined;
			this.flush();
			this.keep();
			void this.send();
		}, gatherMilliseconds);
	}

	/** In the browser, for the case that it is closed before the server has the changes. */
	private keep(): void {
		const { client } = this;
		const { levelId, userId } = this.start;
		const changes = this.opened.unconfirmed;
		this.keeping = this.keeping
			.then(() => keepUnsent({ client, levelId, userId, changes }))
			.catch((failure: unknown) => console.warn('Changes could not be kept here', failure));
	}

	private get unsent(): SentChange[] {
		return this.opened.unconfirmed.filter(({ sequence }) => sequence > this.sentSequence);
	}

	/** The next ones, no more than fit into one message unless a single one is larger. */
	private nextChanges(): SentChange[] {
		let characters = 0;
		const { unsent } = this;
		const count = unsent.findIndex((change) => {
			characters += JSON.stringify(change).length;
			return characters > messageCharacters;
		});
		if (count < 0) return unsent;
		return unsent.slice(0, Math.max(1, count));
	}

	/** One message after another, so that changes arrive in order. */
	private async send(): Promise<void> {
		if (this.isSending) return;
		this.isSending = true;
		while (this.isConnected && (this.unsent.length > 0 || this.presence !== undefined)) {
			const hasChanges = this.unsent.length > 0;
			await this.sendNext();
			if (hasChanges) await pause(gatherMilliseconds);
			else await pause(presenceMilliseconds);
		}
		this.isSending = false;
	}

	private async sendNext(): Promise<void> {
		const changes = this.nextChanges();
		const { presence } = this;
		this.presence = undefined;
		try {
			const delivery = await this.connection.send({ changes, presence });
			if (delivery === 'failed') throw new Error('The server did not take the changes');
			this.noteSent(changes, delivery === 'refused');
		} catch (failure) {
			console.warn('Changes are sent again', failure);
			await pause(retryMilliseconds);
		}
	}

	private noteSent(changes: SentChange[], isRefused: boolean): void {
		const last = changes.at(-1);
		if (last === undefined) return;
		this.sentSequence = Math.max(this.sentSequence, last.sequence);
		if (!isRefused) return;
		changes.forEach(({ sequence }) => this.opened.refuse(sequence));
		this.showArrived();
		showToast('This change could not be shared, so it was taken back.', 'error');
	}

	showPresence(presence: Presence): void {
		this.presence = presence;
		void this.send();
	}

	private receive(events: LiveEvent[]): void {
		this.receiving = this.receiving
			.then(() => this.takeIn(events))
			.catch((failure: unknown) => {
				console.error(failure);
				this.endedMessage = 'Something went wrong. Open the level again.';
				this.connection.stop();
			});
	}

	/** What brings the browser up to date is taken over at once, so that no older state is shown. */
	private async takeIn(events: LiveEvent[]): Promise<void> {
		if (events.some(({ kind }) => kind === 'start')) this.arriving = [];
		if (this.arriving === undefined) {
			this.takeAll(events);
			return;
		}
		this.arriving.push(...events);
		if (!events.some(({ kind }) => kind === 'handled')) return;
		const { arriving } = this;
		this.arriving = undefined;
		// Told again if there are any
		this.viewerCount = 0;
		await this.begin(arriving);
		this.takeAll(arriving);
		this.isConnected = true;
		void this.comments.load();
		this.started();
		void this.send();
	}

	private async begin(events: LiveEvent[]): Promise<void> {
		for (const event of events) {
			if (event.kind !== 'start' || event.content === undefined) continue;
			const shared = await unpackedLevel(event.content, this.start.song);
			if (this.session === undefined) {
				this.session = new SharedSession(this.client, shared, event.revision);
				continue;
			}
			this.flush();
			this.session.restart(shared, event.revision);
		}
	}

	private takeAll(events: LiveEvent[]): void {
		const isAboutPeople = events.every(({ kind }) => kindsAboutPeople.includes(kind));
		if (!isAboutPeople) this.flush();
		events.forEach((event) => this.takeOne(event));
		if (!isAboutPeople) this.showArrived();
	}

	private showArrived(): void {
		const { level } = this;
		this.show(level);
		const isUnsaved = this.opened.unconfirmed.length > 0;
		if (this.isUnsaved && !isUnsaved) this.keep();
		this.isUnsaved = isUnsaved;
	}

	private takeOne(event: LiveEvent): void {
		switch (event.kind) {
			case 'change':
				this.opened.receive(event.change);
				break;
			case 'handled':
				this.opened.settle(event.sequence);
				this.sentSequence = event.sequence;
				break;
			case 'refused':
				this.opened.refuse(event.sequence);
				showToast(event.message, 'error');
				break;
			case 'people':
				this.people = event.people;
				break;
			case 'presence':
				this.placePerson(event.client, event.presence);
				break;
			case 'sharing':
				void this.loadDetails();
				break;
			case 'viewers':
				this.viewerCount = event.count;
				break;
			case 'comment':
			case 'commentGone':
				this.comments.receive(event);
				break;
			// Taken care of by `begin` and by the connection
			case 'start':
			case 'ended':
				break;
		}
	}

	private placePerson(client: string, presence: Presence): void {
		this.people = this.people.map((person) => {
			if (person.client !== client) return person;
			return { ...person, ...presence };
		});
	}

	async loadDetails(): Promise<void> {
		const details = await loadSharing(this.start.levelId);
		if (details !== undefined) this.details = details;
	}

	/** Tries to connect at once, as when the network is back. */
	hurry(): void {
		this.connection.hurry();
	}

	/** While the page is being closed. */
	leave(): void {
		this.flush();
		this.keep();
		const changes = this.unsent;
		if (changes.length === 0 || JSON.stringify(changes).length > lastMessageCharacters) return;
		this.connection.send({ changes }, true).catch(() => {});
	}

	/** Resolves once everything is on the server, or in the browser if that takes too long. */
	async finish(): Promise<void> {
		this.flush();
		this.keep();
		void this.send();
		const end = Date.now() + longestFinishMilliseconds;
		while (this.isConnected && this.isUnsaved && Date.now() < end) {
			await pause(gatherMilliseconds / 2);
		}
		await this.keeping;
	}

	stop(): void {
		clearTimeout(this.timer);
		this.connection.stop();
	}
}
