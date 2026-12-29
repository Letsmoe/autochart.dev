/** Watching a level while others edit it: takes over everything they do and sends nothing. */
import type { Level } from '#lib/level/index.ts';
import { openLevelPath, type ViewerEvent, type WatchedPerson } from '#lib/shared/openLevels.ts';
import { SharedSession } from '#lib/sharing/session.ts';
import { EventConnection } from './eventConnection';
import type { LevelHistory } from './history';
import { LevelComments } from './levelComments.svelte';
import { unpackedLevel } from './sharedEditing.svelte';

const longestOpeningMilliseconds = 30_000;

function pause(milliseconds: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export class Watching implements LevelHistory<Level> {
	readonly canUndo = false;
	readonly canRedo = false;
	/** Those who edit the level. */
	people = $state.raw<WatchedPerson[]>([]);
	/** The one whose place in the song is kept up with, or empty. */
	followedClient = $state('');
	isConnected = $state(false);
	/** Why the level is no longer shown. */
	endedMessage = $state('');
	readonly comments: LevelComments;

	private readonly connection: EventConnection<ViewerEvent>;
	private session: SharedSession | undefined;
	private receiving: Promise<void> = Promise.resolve();
	private show: (level: Level) => void = () => {};
	private started: () => void = () => {};

	private constructor(
		id: string,
		private readonly song: Uint8Array
	) {
		this.comments = new LevelComments(openLevelPath(id));
		this.connection = new EventConnection<ViewerEvent>(`${openLevelPath(id)}/live?`, {
			revision: () => this.revision,
			receive: (events) => this.receive(events),
			lost: () => (this.isConnected = false),
			ended: (message) => (this.endedMessage = message)
		});
	}

	/** Resolves once the level is there. */
	static async open(id: string, song: Uint8Array): Promise<Watching> {
		const watching = new Watching(id, song);
		const opened = new Promise<void>((resolve) => (watching.started = resolve));
		const connected = watching.connection.run();
		await Promise.race([opened, connected, pause(longestOpeningMilliseconds)]);
		if (watching.session === undefined) {
			watching.stop();
			throw new Error(watching.endedMessage || 'This level could not be opened.');
		}
		return watching;
	}

	private get revision(): number {
		if (this.session === undefined) return -1;
		return this.session.revision;
	}

	get level(): Level {
		return (this.session as SharedSession).view.level;
	}

	get followed(): WatchedPerson | undefined {
		return this.people.find(({ client }) => client === this.followedClient);
	}

	/** `show` is called with every state that the work of the others leads to. */
	follow(show: (level: Level) => void): void {
		this.show = show;
	}

	push(): Level {
		return this.level;
	}

	undo(): Level {
		return this.level;
	}

	redo(): Level {
		return this.level;
	}

	carriedOver(): Level {
		return this.level;
	}

	private receive(events: ViewerEvent[]): void {
		this.receiving = this.receiving
			.then(() => this.takeAll(events))
			.catch((failure: unknown) => {
				console.error(failure);
				this.endedMessage = 'Something went wrong. Open the level again.';
				this.connection.stop();
			});
	}

	private async takeAll(events: ViewerEvent[]): Promise<void> {
		for (const event of events) await this.take(event);
		if (events.some(({ kind }) => kind === 'change' || kind === 'start')) this.show(this.level);
	}

	private async take(event: ViewerEvent): Promise<void> {
		if (event.kind === 'start') await this.begin(event);
		if (event.kind === 'change') this.session?.receive(event.change);
		if (event.kind === 'people') this.people = event.people;
		if (event.kind === 'comment' || event.kind === 'commentGone') this.comments.receive(event);
	}

	private async begin({ revision, content }: ViewerEvent & { kind: 'start' }): Promise<void> {
		if (content !== undefined) {
			this.session = new SharedSession('viewer', await unpackedLevel(content, this.song), revision);
		}
		this.isConnected = true;
		void this.comments.load();
		this.started();
	}

	/** Tries to connect at once, as when the network is back. */
	hurry(): void {
		this.connection.hurry();
	}

	stop(): void {
		this.connection.stop();
	}
}
