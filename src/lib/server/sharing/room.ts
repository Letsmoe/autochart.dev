/**
 * One shared level that is open. All changes to it go through here, one after another: each is checked, stored
 * and then sent to everybody, so whatever somebody was told is kept also outlives the server.
 */
import type { Surreal } from 'surrealdb';
import { LevelError } from '#lib/level/errors.ts';
import type { Level } from '#lib/level/index.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { createLock } from '#lib/server/storage/lock.ts';
import type { LiveEvent, Presence, PresentPerson } from '#lib/shared/liveEditing.ts';
import type { ViewerEvent } from '#lib/shared/openLevels.ts';
import type { Operation, TempoOperation } from '#lib/sharing/operations.ts';
import type { ConfirmedChange, SentChange } from '#lib/sharing/session.ts';
import { applyOperations, sharedTempo, type SharedLevel } from '#lib/sharing/sharedLevel.ts';
import { caughtUp, type TempoChange } from '#lib/sharing/tempoCatchUp.ts';
import { assertImpersonal, checkChange } from './changeChecks';
import { Crowd, seenByViewers, type Viewer } from './crowd';
import { encodedEvents } from './eventStream';
import {
	loadChanges,
	loadSnapshot,
	packedContent,
	storeChange,
	storeSnapshot,
	unpackedContent,
	type StoredChange
} from './sharedRecords';

export interface Connection {
	client: string;
	userId: string;
	/** Accounts whose comments this one does not get, because one of them blocked the other. */
	blocked?: ReadonlySet<string>;
	send: (event: LiveEvent) => void;
	close: () => void;
}

export type ChangeNotice = (id: string, before: Level, after: Level) => Promise<void>;

/** From so many changes or characters since the last snapshot on, there is a new one. */
const snapshotChanges = 300;
const snapshotCharacters = 3_000_000;
/** How many changes are kept at hand for those who come back after a lost connection. */
const recentChanges = 600;
/** As JSON; a level of ten thousand notes has about one million. */
const mostCharacters = 100_000_000;
const rememberedTabs = 300;
const rememberedTempos = 30;

interface Contents {
	shared: SharedLevel;
	revision: number;
	handled: Map<string, number>;
	tempoChanges: TempoChange[];
}

function anonymous({ revision, operations }: ConfirmedChange): ConfirmedChange {
	return { revision, client: '', sequence: 0, operations };
}

export class Room {
	private readonly withLock = createLock();
	private readonly connections = new Map<string, Connection>();
	private readonly people = new Map<string, PresentPerson>();
	/** The accounts that the browser tabs belong to. */
	private readonly tabs = new Map<string, string>();
	private isEnded = false;
	private noticeChange: ChangeNotice = () => Promise.resolve();
	/** The accounts that viewers may know by name. */
	private named = new Set<string>();
	/** What everybody who starts to watch gets first, for the snapshot of that revision. */
	private firstChunk: { revision: number; chunk: Uint8Array } = {
		revision: -1,
		chunk: new Uint8Array()
	};
	readonly crowd = new Crowd({
		people: () => seenByViewers([...this.people.values()], this.named),
		tellCount: (count) => this.sendAll({ kind: 'viewers', count })
	});
	private recent: StoredChange[] = [];
	private snapshot: { revision: number; content: Uint8Array };
	/** Characters of the changes since the snapshot, and of the level at that time. */
	private sinceSnapshot = 0;

	private constructor(
		private readonly surreal: Surreal,
		readonly id: string,
		private readonly contents: Contents,
		content: Uint8Array,
		private levelCharacters: number,
		/** The revision that the level in progress has. */
		private savedRevision: number
	) {
		this.snapshot = { revision: contents.revision, content };
	}

	/** Undefined if the level is not shared. */
	static async open(
		surreal: Surreal,
		id: string,
		noticeChange: ChangeNotice
	): Promise<Room | undefined> {
		const stored = await loadSnapshot(surreal, id);
		if (!stored) return undefined;
		const { content, revision, savedRevision, handled, tempoChanges } = stored;
		const { shared, characters } = await unpackedContent(content);
		const contents = {
			shared,
			revision,
			handled: new Map(Object.entries(handled)),
			tempoChanges
		};
		const room = new Room(surreal, id, contents, content, characters, savedRevision);
		room.noticeChange = noticeChange;
		for (const change of await loadChanges(surreal, id, revision)) {
			room.takeOver(change, applyOperations(room.contents.shared, change.operations));
		}
		return room;
	}

	get shared(): SharedLevel {
		return this.contents.shared;
	}

	get revision(): number {
		return this.contents.revision;
	}

	get isEmpty(): boolean {
		return this.connections.size === 0 && this.crowd.size === 0;
	}

	get connected(): Connection[] {
		return [...this.connections.values()];
	}

	get hasUnsavedChanges(): boolean {
		return this.savedRevision < this.revision;
	}

	/** `revision` is what the browser has already, or -1. */
	enter(connection: Connection, person: PresentPerson, revision: number): Promise<void> {
		return this.withLock(() => {
			if (this.isEnded) connection.close();
			this.tabs.set(connection.client, connection.userId);
			this.connections.get(connection.client)?.close();
			this.connections.set(connection.client, connection);
			this.people.set(connection.client, person);
			this.bringUpToDate(connection, revision);
			this.sendPeople();
			if (this.crowd.size > 0) connection.send({ kind: 'viewers', count: this.crowd.size });
			return Promise.resolve();
		});
	}

	private bringUpToDate({ client, send }: Connection, revision: number): void {
		if (this.canCatchUp(revision)) {
			send({ kind: 'start', revision });
			this.sendChangesSince(revision, send);
		} else {
			const content = Buffer.from(this.snapshot.content).toString('base64');
			send({ kind: 'start', revision: this.snapshot.revision, content });
			this.sendChangesSince(this.snapshot.revision, send);
		}
		const sequence = this.contents.handled.get(client) || 0;
		send({ kind: 'handled', sequence });
	}

	private canCatchUp(revision: number): boolean {
		const oldest = this.recent[0]?.revision || this.revision + 1;
		return revision >= oldest - 1 && revision <= this.revision;
	}

	/** Lets somebody watch. `revision` is what the browser has already, or -1. */
	watch(viewer: Viewer, revision: number): void {
		if (this.isEnded) {
			viewer.close();
			return;
		}
		this.crowd.enter(viewer, this.chunksSince(revision));
	}

	private chunksSince(revision: number): Uint8Array[] {
		if (this.canCatchUp(revision)) {
			return [encodedEvents([{ kind: 'start', revision }, ...this.changesSince(revision)])];
		}
		if (this.firstChunk.revision !== this.snapshot.revision) {
			const content = Buffer.from(this.snapshot.content).toString('base64');
			const start = { kind: 'start' as const, revision: this.snapshot.revision, content };
			this.firstChunk = { revision: start.revision, chunk: encodedEvents([start]) };
		}
		const { revision: first, chunk } = this.firstChunk;
		return [chunk, encodedEvents(this.changesSince(first))];
	}

	/** Without who made them. */
	private changesSince(revision: number): ViewerEvent[] {
		return this.recent
			.filter((change) => change.revision > revision)
			.map((change) => ({ kind: 'change', change: anonymous(change) }));
	}

	/** Viewers get to know the names of these accounts and of nobody else. */
	nameToViewers(userIds: string[]): void {
		this.named = new Set(userIds);
		this.crowd.updatePeople();
	}

	private sendChangesSince(revision: number, send: Connection['send']): void {
		for (const change of this.recent.filter((candidate) => candidate.revision > revision)) {
			send({ kind: 'change', change });
		}
	}

	leave(connection: Connection): void {
		if (this.connections.get(connection.client) !== connection) return;
		this.connections.delete(connection.client);
		this.people.delete(connection.client);
		this.sendPeople();
	}

	private sendPeople(): void {
		this.sendAll({ kind: 'people', people: [...this.people.values()] });
		this.crowd.updatePeople();
	}

	sendAll(event: LiveEvent): void {
		this.connected.forEach(({ send }) => send(event));
	}

	/** Sends something that is by an account to all editors but those who should not see it. */
	sendOf(authorId: string, event: LiveEvent): void {
		this.connected
			.filter(({ blocked }) => !blocked?.has(authorId))
			.forEach(({ send }) => send(event));
	}

	showPresence(client: string, userId: string, presence: Presence): void {
		const person = this.people.get(client);
		if (person?.userId !== userId) return;
		Object.assign(person, presence);
		this.connected
			.filter((other) => other.client !== client)
			.forEach(({ send }) => send({ kind: 'presence', client, presence }));
		this.crowd.updatePeople();
	}

	/** Takes over what makes sense, in the order given. Resolves once it is stored. */
	submit(userId: string, client: string, changes: SentChange[]): Promise<void> {
		return this.withLock(async () => {
			this.assertOwnTab(userId, client);
			for (const change of changes) {
				await this.submitOne(client, change);
			}
			if (this.needsSnapshot) await this.takeSnapshot();
		});
	}

	/** Nobody can use up the numbers of somebody else's tab. */
	isTabOf(client: string, userId: string): boolean {
		const known = this.tabs.get(client);
		return known === undefined || known === userId;
	}

	private assertOwnTab(userId: string, client: string): void {
		if (this.isEnded) throw new RequestError(404, 'This level is no longer edited together.');
		if (!this.isTabOf(client, userId)) throw new RequestError(403, 'This is not your editor.');
		this.tabs.set(client, userId);
	}

	/** The one somebody has already, or the first that nobody has. */
	colorFor(userId: string): number {
		const people = [...this.people.values()];
		const own = people.find((person) => person.userId === userId);
		if (own !== undefined) return own.color;
		const taken = new Set(people.map(({ color }) => color));
		let color = 0;
		while (taken.has(color)) color += 1;
		return color;
	}

	private async submitOne(client: string, change: SentChange): Promise<void> {
		const { sequence, base } = change;
		if (sequence <= (this.contents.handled.get(client) || 0)) return;
		const sent = JSON.stringify(change.operations);
		try {
			const operations = this.caughtUp(change.operations, base);
			const shared = this.checked(operations, sent.length);
			await this.tellChange(shared);
			const revision = this.revision + 1;
			await storeChange(this.surreal, this.id, { revision, client, sequence, operations });
			const isAsSent = JSON.stringify(operations) === sent;
			this.takeOver({ revision, client, sequence, operations }, shared);
			this.announce({ revision, client, sequence, operations }, isAsSent);
		} catch (failure) {
			if (!(failure instanceof LevelError)) throw failure;
			this.contents.handled.set(client, sequence);
			this.connections.get(client)?.send({ kind: 'refused', sequence, message: failure.message });
		}
	}

	/** A version that cannot be kept does not stop the editing. */
	private async tellChange(after: SharedLevel): Promise<void> {
		try {
			await this.noticeChange(this.id, this.shared.level, after.level);
		} catch (error) {
			console.error('A version of a shared level could not be kept', error);
		}
	}

	/** Beats that were counted on a grid the level no longer has are counted anew. */
	private caughtUp(operations: Operation[], base: number): Operation[] {
		return this.contents.tempoChanges
			.filter(({ revision }) => revision > base)
			.reduce((result, change) => caughtUp(result, change, this.shared), operations);
	}

	private checked(operations: Operation[], characters: number): SharedLevel {
		if (this.levelCharacters + this.sinceSnapshot + characters > mostCharacters) {
			throw new LevelError('The level is too large to be edited together.');
		}
		assertImpersonal(operations);
		const shared = applyOperations(this.shared, operations);
		checkChange(this.shared, shared);
		return shared;
	}

	private takeOver(change: StoredChange, shared: SharedLevel): void {
		const { contents } = this;
		const { revision, client, sequence, operations } = change;
		const tempo = operations.find(({ kind }) => kind === 'tempo') as TempoOperation | undefined;
		if (tempo !== undefined) {
			const added = { revision, from: sharedTempo(contents.shared), to: tempo.to };
			contents.tempoChanges = [...contents.tempoChanges, added].slice(-rememberedTempos);
		}
		contents.shared = shared;
		contents.revision = revision;
		// Set anew, so that the tabs that were quiet for longest are forgotten first
		contents.handled.delete(client);
		contents.handled.set(client, sequence);
		this.recent = [...this.recent, change].slice(-2 * recentChanges);
		this.sinceSnapshot += JSON.stringify(operations).length;
	}

	private announce(change: ConfirmedChange, isAsSent: boolean): void {
		this.crowd.addChange(anonymous(change));
		for (const { client, send } of this.connected) {
			if (client === change.client && isAsSent) {
				send({ kind: 'change', change: { ...change, operations: undefined } });
				continue;
			}
			send({ kind: 'change', change });
		}
	}

	private get needsSnapshot(): boolean {
		return (
			this.revision - this.snapshot.revision >= snapshotChanges ||
			this.sinceSnapshot >= snapshotCharacters
		);
	}

	private async takeSnapshot(): Promise<void> {
		const { shared, revision, handled, tempoChanges } = this.contents;
		const { content, characters } = await packedContent(shared);
		const latest = [...handled].slice(-rememberedTabs);
		await storeSnapshot(this.surreal, this.id, {
			content,
			revision,
			savedRevision: this.savedRevision,
			handled: Object.fromEntries(latest),
			tempoChanges
		});
		this.snapshot = { revision, content };
		this.levelCharacters = characters;
		this.sinceSnapshot = 0;
		this.recent = this.recent.slice(-recentChanges);
	}

	/** Runs `write` with the level as it is, if it has changed since the last time. */
	save(write: (shared: SharedLevel) => Promise<void>): Promise<void> {
		return this.withLock(async () => {
			if (!this.hasUnsavedChanges) return;
			await write(this.shared);
			this.savedRevision = this.revision;
			await this.takeSnapshot();
		});
	}

	/** Ends the connections of an account, or all of them for good. */
	end(message: string, userId?: string): void {
		if (userId === undefined) {
			this.isEnded = true;
			this.crowd.end(message);
		}
		for (const connection of this.connected) {
			if (userId === undefined || connection.userId === userId) {
				connection.send({ kind: 'ended', message });
				connection.close();
			}
		}
	}
}
