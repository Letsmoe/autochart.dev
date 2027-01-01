import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { surql, type Surreal } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { insert, remove as removeObjects } from '#lib/editor/operations.ts';
import { readLevel, type Beatmap, type Level } from '#lib/level/index.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryRows } from '#lib/server/db/client.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { Friends } from '#lib/server/friends/friends.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { LevelService } from '#lib/server/levels/levelService.ts';
import { LevelsInProgress } from '#lib/server/levels/levelsInProgress.ts';
import { ProgressSongs } from '#lib/server/levels/progressSongs.ts';
import { assertSameOrigin, readLiveMessage } from '#lib/server/sharing/liveRequest.ts';
import { LiveConnections } from '#lib/server/sharing/liveConnections.ts';
import { mappersOf } from '#lib/server/sharing/mappers.ts';
import { Rooms } from '#lib/server/sharing/rooms.ts';
import { SharedLevels } from '#lib/server/sharing/sharedLevels.ts';
import { unpackedContent } from '#lib/server/sharing/sharedRecords.ts';
import { AccountSongFiles } from '#lib/server/songs/accountSongFiles.ts';
import { createFileStorage } from '#lib/server/storage/blobStorage.ts';
import { Staydown } from '#lib/server/takedowns/staydown.ts';
import { liveLimits, type LiveEvent } from '#lib/shared/liveEditing.ts';
import { newProgressId } from '#lib/shared/levelsInProgress.ts';
import { SharedSession, type SentChange } from '#lib/sharing/session.ts';
import { changeBetween, packLevel } from '#lib/sharing/sharedLevel.ts';
import { createLevelUpload, ownSong } from '../support/levelFixture';
import { makeSong } from '../support/songs';
import { createTestDatabase } from '../support/testDatabase';

let surreal: Surreal;
let removeDatabase: () => Promise<void>;
let directory: string;
let levels: LevelsInProgress;
let shared: SharedLevels;
let live: LiveConnections;
let friends: Friends;
let owner: SessionUser;
let friend: SessionUser;
let guest: SessionUser;

async function createUser(name: string): Promise<SessionUser> {
	const user = { name, email: `${name}@example.org`, role: 'user', emailVerified: true };
	const stored = { ...user, suspended: false, createdAt: new Date(), updatedAt: new Date() };
	await surreal.query(surql`CREATE ${userRecord(name)} CONTENT ${stored}`);
	return { ...user, id: name, suspended: false };
}

/** As after the start of the server: nothing is in memory. */
function startServer(): void {
	const rooms = new Rooms(surreal);
	const songs = new ProgressSongs(
		surreal,
		new AccountSongFiles(surreal, createFileStorage(directory)),
		() => Promise.resolve(false)
	);
	levels = new LevelsInProgress(surreal, songs, (id) => rooms.save(id));
	shared = new SharedLevels(surreal, rooms);
	live = new LiveConnections(rooms);
}

async function createLevel(songName: string): Promise<string> {
	const id = newProgressId();
	const upload = { content: createLevelUpload({ songName }), cover: undefined, publishedId: '' };
	await levels.save(owner, id, { ...upload, basedOn: 0 });
	await levels.keepSong(owner, id, makeSong(songName));
	return id;
}

async function createShared(songName: string): Promise<string> {
	const id = await createLevel(songName);
	await shared.addFriend(owner, id, friend.id);
	return id;
}

function publish(title: string): Promise<string> {
	const staydown = new Staydown(surreal, () => new Date());
	const service = new LevelService(surreal, createFileStorage(directory), staydown);
	const details = { title, description: '', tags: [], visibility: 'public' as const, ...ownSong };
	return service.publish(owner, details, createLevelUpload({ songName: title }));
}

function newClient(): string {
	return crypto.randomUUID().replaceAll('-', '');
}

/** One browser tab that has the level open. */
class Tab {
	readonly client = newClient();
	session: SharedSession | undefined;
	readonly events: LiveEvent[] = [];
	private reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
	private unread = '';

	constructor(
		readonly user: SessionUser,
		readonly levelId: string
	) {}

	async connect(): Promise<void> {
		await shared.access(this.user, this.levelId);
		let revision = -1;
		if (this.session !== undefined) revision = this.session.revision;
		const response = await live.open(this.user, this.levelId, { client: this.client, revision });
		this.reader = (response.body as ReadableStream<Uint8Array>).getReader();
		await this.readUntil('people');
	}

	async disconnect(): Promise<void> {
		await this.reader?.cancel();
	}

	/** Takes in everything up to the first event of this kind. */
	async readUntil(kind: LiveEvent['kind']): Promise<LiveEvent> {
		for (;;) {
			const event = await this.next();
			await this.take(event);
			if (event.kind === kind) return event;
		}
	}

	private async next(): Promise<LiveEvent> {
		while (!this.unread.includes('\n\n')) {
			const { done, value } = await (this.reader as ReadableStreamDefaultReader<Uint8Array>).read();
			if (done) throw new Error('The connection was closed');
			this.unread += new TextDecoder().decode(value);
		}
		const end = this.unread.indexOf('\n\n');
		const text = this.unread.slice(0, end);
		this.unread = this.unread.slice(end + 2);
		if (!text.startsWith('data: ')) return this.next();
		return JSON.parse(text.slice(6)) as LiveEvent;
	}

	private async take(event: LiveEvent): Promise<void> {
		this.events.push(event);
		if (event.kind === 'start' && event.content !== undefined) {
			const content = await unpackedContent(Buffer.from(event.content, 'base64'));
			this.session = new SharedSession(this.client, content.shared, event.revision);
		}
		if (event.kind === 'change') this.opened.receive(event.change);
		if (event.kind === 'handled') this.opened.settle(event.sequence);
		if (event.kind === 'refused') this.opened.refuse(event.sequence);
	}

	get opened(): SharedSession {
		return this.session as SharedSession;
	}

	get level(): Level {
		return this.opened.view.level;
	}

	edit(change: (beatmap: Beatmap) => Beatmap): void {
		const [first, ...others] = this.level.difficulties;
		const difficulties = [{ ...first, beatmap: change(first.beatmap) }, ...others];
		const made = changeBetween(this.opened.view, { ...this.level, difficulties });
		this.opened.add(made.operations, made.shared);
	}

	async send(changes: SentChange[] = this.opened.unconfirmed): Promise<void> {
		const message = readLiveMessage(
			JSON.parse(JSON.stringify({ client: this.client, changes })) as Record<string, unknown>
		);
		await shared.access(this.user, this.levelId);
		const room = await shared.rooms.open(this.levelId);
		await room.submit(this.user.id, this.client, message.changes || []);
	}
}

const placed = { beat: 50.5, x: 2, y: 1, color: 1, direction: 0, angleOffset: 0 };

function withNote(beat: number) {
	return (beatmap: Beatmap) => insert(beatmap, 'notes', [{ ...placed, beat }]).beatmap;
}

function withTurns(level: Level, rotationEvents: Beatmap['rotationEvents']): Level {
	const [first, ...others] = level.difficulties;
	const turned = { ...first, beatmap: { ...first.beatmap, rotationEvents } };
	return { ...level, difficulties: [turned, ...others] };
}

function beatsOf(level: Level): number[] {
	return level.difficulties[0].beatmap.notes.map(({ beat }) => beat);
}

beforeAll(async () => {
	({ surreal, remove: removeDatabase } = await createTestDatabase());
	await runMigrations(surreal);
	directory = await mkdtemp(join(tmpdir(), 'autochart-shared-'));
	startServer();
	friends = new Friends(surreal);
	owner = await createUser('owner');
	friend = await createUser('friend');
	guest = await createUser('guest');
	await friends.request(owner.id, friend.id);
	await friends.accept(friend.id, owner.id);
});

afterAll(async () => {
	await removeDatabase();
	await rm(directory, { recursive: true, force: true });
});

describe('who may edit a level', () => {
	it('lets nobody in but the owner until they are added', async () => {
		const id = await createLevel('Alone');
		await expect(shared.access(friend, id)).rejects.toMatchObject({ status: 404 });
		await expect(shared.addFriend(friend, id, friend.id)).rejects.toMatchObject({ status: 404 });
		await expect(shared.addFriend(owner, id, guest.id)).rejects.toMatchObject({ status: 403 });
		const { friends: offered } = await shared.details(owner, id);
		expect(offered).toEqual([{ id: friend.id, name: 'friend' }]);
		await shared.addFriend(owner, id, friend.id);
		await expect(shared.access(friend, id)).resolves.toMatchObject({ role: 'mapper' });
		const seen = await shared.details(friend, id);
		expect(seen.people.map(({ name, role }) => [name, role])).toEqual([
			['owner', 'owner'],
			['friend', 'mapper']
		]);
		await expect(shared.listOf(friend.id)).resolves.toContainEqual({
			id,
			ownerId: owner.id,
			ownerName: 'owner'
		});
	});

	it('needs the song in the account', async () => {
		const id = newProgressId();
		const upload = { content: createLevelUpload({}), cover: undefined, publishedId: '' };
		await levels.save(owner, id, { ...upload, basedOn: 0 });
		await expect(shared.renewLink(owner, id)).rejects.toMatchObject({ status: 409 });
	});

	it('invites by a link until it is turned off', async () => {
		const [id, other] = [await createLevel('Link'), await createShared('No link')];
		const token = await shared.renewLink(owner, id);
		await expect(shared.invitation(token)).resolves.toEqual({
			ownerName: 'owner',
			songName: 'Link'
		});
		const { inviteToken } = await shared.details(owner, id);
		expect(inviteToken).toBe(token);
		await expect(shared.join(guest, token)).resolves.toBe(id);
		expect((await shared.details(guest, id)).inviteToken).toBe('');
		await expect(shared.renewLink(guest, id)).rejects.toMatchObject({ status: 403 });
		await shared.removeMember(owner, id, guest.id);
		await expect(shared.access(guest, id)).rejects.toMatchObject({ status: 404 });
		await expect(shared.join(guest, token)).rejects.toMatchObject({ status: 404 });
		await expect(shared.invitation(token)).resolves.toBeUndefined();
		await expect(shared.access(friend, other)).resolves.toMatchObject({ role: 'mapper' });
	});

	it('does not let in who the owner has blocked', async () => {
		const id = await createLevel('Blocked');
		const blocked = await createUser('blocked');
		await friends.block(owner.id, blocked.id);
		const token = await shared.renewLink(owner, id);
		await expect(shared.join(blocked, token)).rejects.toMatchObject({ status: 404 });
	});

	it('has room for a limited number of people', async () => {
		const id = await createLevel('Full');
		const token = await shared.renewLink(owner, id);
		for (let index = 0; index < liveLimits.members; index++) {
			await shared.join(await createUser(`crowd${index}`), token);
		}
		await expect(shared.join(guest, token)).rejects.toMatchObject({ status: 409 });
	});

	it('lets people leave, but not remove others', async () => {
		const id = await createShared('Leaving');
		await expect(shared.removeMember(friend, id, owner.id)).rejects.toMatchObject({ status: 403 });
		await shared.removeMember(friend, id, friend.id);
		await expect(shared.access(friend, id)).rejects.toMatchObject({ status: 404 });
	});
});

describe('the live connection', () => {
	it('brings everybody to the same state', async () => {
		const id = await createShared('Together');
		const [first, second] = [new Tab(owner, id), new Tab(friend, id)];
		await first.connect();
		await second.connect();
		first.edit(withNote(50.5));
		second.edit(withNote(51.5));
		second.edit((beatmap) => removeObjects(beatmap, new Set([beatmap.notes[0]])).beatmap);
		await first.send();
		await second.send();
		for (const tab of [first, second]) {
			await tab.readUntil('change');
			await tab.readUntil('change');
			await tab.readUntil('change');
		}
		expect(packLevel(first.opened.view)).toEqual(packLevel(second.opened.view));
		expect(beatsOf(first.level)).toEqual(expect.arrayContaining([50.5, 51.5]));
		expect(beatsOf(first.level)).toHaveLength(41);
		const { content } = await levels.content(owner, id);
		expect(beatsOf(await readLevel(content))).toEqual(beatsOf(first.level));
		await Promise.all([first.disconnect(), second.disconnect()]);
	});

	it('catches up after a lost connection and a restart, and takes nothing twice', async () => {
		const id = await createShared('Restart');
		const [first, second] = [new Tab(owner, id), new Tab(friend, id)];
		await first.connect();
		await second.connect();
		await second.disconnect();
		first.edit(withNote(60.5));
		await first.send();
		await first.readUntil('change');
		second.edit(withNote(61.5));
		await second.send();
		const resent = second.opened.unconfirmed;
		await first.disconnect();
		startServer();
		await second.connect();
		await second.send(resent);
		await first.connect();
		expect(second.opened.unconfirmed).toHaveLength(0);
		expect(packLevel(first.opened.view)).toEqual(packLevel(second.opened.view));
		const added = beatsOf(first.level).filter((beat) => beat > 60);
		expect(added).toEqual([60.5, 61.5]);
		await Promise.all([first.disconnect(), second.disconnect()]);
	});

	it('goes on after many changes, of which only a snapshot is kept', async () => {
		const id = await createShared('Many');
		const tab = new Tab(owner, id);
		await tab.connect();
		for (let index = 0; index < 320; index++) {
			tab.edit(withNote(100 + index));
		}
		await tab.send();
		await tab.disconnect();
		const left = await queryRows(
			surreal,
			surql`SELECT VALUE revision FROM sharedLevelChange WHERE level.songName = 'Many'`
		);
		expect(left).toHaveLength(0);
		startServer();
		const later = new Tab(friend, id);
		await later.connect();
		expect(beatsOf(later.level)).toHaveLength(360);
		await later.disconnect();
	});

	it('takes turns of the player', async () => {
		const id = await createShared('Turned');
		const [first, second] = [new Tab(owner, id), new Tab(friend, id)];
		await first.connect();
		await second.connect();
		const turn = { beat: 4, late: 0, degrees: 30 };
		first.edit((beatmap) => insert(beatmap, 'rotationEvents', [turn]).beatmap);
		await first.send();
		await second.readUntil('change');
		expect(second.level.difficulties[0].beatmap.rotationEvents).toMatchObject([turn]);
		const { operations } = changeBetween(
			second.opened.view,
			withTurns(second.level, [{ ...turn, degrees: 15 }])
		);
		const broken = JSON.parse(
			JSON.stringify(operations).replace('15', '"far"')
		) as SentChange['operations'];
		second.opened.add(operations, second.opened.view);
		await second.send([{ sequence: 1, base: second.opened.revision, operations: broken }]);
		await expect(second.readUntil('refused')).resolves.toMatchObject({ sequence: 1 });
		await first.disconnect();
		await second.disconnect();
	});

	it('refuses what makes no sense, and only that', async () => {
		const id = await createShared('Refused');
		const tab = new Tab(friend, id);
		await tab.connect();
		tab.edit(withNote(70.5));
		const { operations } = tab.opened.unconfirmed[0];
		const broken = JSON.parse(
			JSON.stringify(operations).replace('70.5', '"soon"')
		) as SentChange['operations'];
		await tab.send([{ sequence: 1, base: 0, operations: broken }]);
		const refused = await tab.readUntil('refused');
		expect(refused).toMatchObject({ sequence: 1 });
		expect(tab.opened.unconfirmed).toHaveLength(0);
		tab.edit(withNote(70.5));
		await tab.send();
		await tab.readUntil('change');
		expect(beatsOf(tab.level)).toContain(70.5);
		await tab.disconnect();
	});

	it('tells who is there and what they select', async () => {
		const id = await createShared('Presence');
		const [first, second] = [new Tab(owner, id), new Tab(friend, id)];
		await first.connect();
		await second.connect();
		const event = await first.readUntil('people');
		const people = event.kind === 'people' && event.people;
		expect(people).toMatchObject([{ name: 'owner' }, { name: 'friend' }]);
		const colors = new Set((people || []).map(({ color }) => color));
		expect(colors.size).toBe(2);
		const presence = { difficultyId: 'a', seconds: 3, isPlaying: false, selectedIds: ['b'] };
		const room = await shared.rooms.open(id);
		room.showPresence(second.client, owner.id, presence);
		room.showPresence(second.client, friend.id, presence);
		await expect(first.readUntil('presence')).resolves.toMatchObject({ presence });
		await Promise.all([first.disconnect(), second.disconnect()]);
	});

	it('does not take changes in the name of another tab', async () => {
		const id = await createShared('Foreign');
		const tab = new Tab(owner, id);
		await tab.connect();
		const room = await shared.rooms.open(id);
		await expect(room.submit(friend.id, tab.client, [])).rejects.toMatchObject({ status: 403 });
		const arrival = { client: tab.client, revision: -1 };
		await expect(live.open(friend, id, arrival)).rejects.toMatchObject({ status: 403 });
		await tab.disconnect();
	});

	it('limits the connections of an account', async () => {
		const id = await createShared('Tabs');
		const tabs = Array.from({ length: liveLimits.connectionsPerUser }, () => new Tab(owner, id));
		for (const tab of tabs) await tab.connect();
		await expect(new Tab(owner, id).connect()).rejects.toMatchObject({ status: 429 });
		await tabs[0].disconnect();
		const next = new Tab(owner, id);
		await next.connect();
		await Promise.all([next, ...tabs.slice(1)].map((tab) => tab.disconnect()));
	});

	it('ends for who is removed and when the level is deleted', async () => {
		const id = await createShared('Ending');
		const [first, second] = [new Tab(owner, id), new Tab(friend, id)];
		await first.connect();
		await second.connect();
		await shared.removeMember(owner, id, friend.id);
		await second.readUntil('ended');
		await expect(second.send([])).rejects.toMatchObject({ status: 404 });
		await levels.remove(owner, id);
		await shared.endDeleted(id);
		await first.readUntil('ended');
		await expect(shared.rooms.open(id)).rejects.toMatchObject({ status: 404 });
		const rows = await queryRows(surreal, surql`SELECT id FROM sharedLevelMember WHERE !level.id`);
		expect(rows).toHaveLength(0);
	});

	it('ends for accounts that are suspended', async () => {
		const id = await createShared('Suspended');
		const suspended = await createUser('suspended');
		await shared.join(suspended, await shared.renewLink(owner, id));
		const tab = new Tab(suspended, id);
		await tab.connect();
		await surreal.query(surql`UPDATE ${userRecord(suspended.id)} SET suspended = true`);
		await shared.rooms.runJob();
		await tab.readUntil('ended');
	});

	it('only takes requests of the site itself', () => {
		const request = (headers: Record<string, string>) =>
			new Request('https://autochart.example/api', { headers });
		const check = (headers: Record<string, string>) =>
			assertSameOrigin(request(headers), 'https://autochart.example');
		expect(() => check({ origin: 'https://other.example' })).toThrow();
		expect(() => check({ 'sec-fetch-site': 'cross-site' })).toThrow();
		expect(() => check({ origin: 'https://autochart.example' })).not.toThrow();
	});
});

describe('a shared level as a whole', () => {
	it('is listed as it is, also while somebody has it open', async () => {
		const id = await createShared('Listed');
		const tab = new Tab(friend, id);
		await tab.connect();
		tab.edit(withNote(90.5));
		await tab.send();
		await shared.saveOpen(friend.id);
		const [listed] = await levels.listShared(new Map([[id, 'owner']]));
		expect(listed).toMatchObject({ ownerName: 'owner', difficulties: [{ notes: 41 }] });
		await tab.disconnect();
	});

	it('is not overwritten by a browser that does not know that it is shared', async () => {
		const id = await createShared('Overwritten');
		const { revision } = await levels.content(owner, id);
		const upload = { content: createLevelUpload({}), cover: undefined, publishedId: '' };
		await expect(levels.save(owner, id, { ...upload, basedOn: revision })).rejects.toMatchObject({
			status: 409
		});
	});

	it('is only the owner’s again, with everything the others did', async () => {
		const id = await createShared('Stopped');
		const tab = new Tab(friend, id);
		await tab.connect();
		tab.edit(withNote(80.5));
		await tab.send();
		await expect(shared.stop(friend, id)).rejects.toMatchObject({ status: 403 });
		await shared.stop(owner, id);
		await tab.readUntil('ended');
		await expect(shared.access(friend, id)).rejects.toMatchObject({ status: 404 });
		const { content, revision } = await levels.content(owner, id);
		expect(beatsOf(await readLevel(content))).toContain(80.5);
		const upload = { content, cover: undefined, publishedId: '', basedOn: revision };
		await expect(levels.save(owner, id, upload)).resolves.toBe(revision + 1);
	});

	it('names those who agreed on the published level', async () => {
		const id = await createShared('Credited');
		await shared.join(guest, await shared.renewLink(owner, id));
		await shared.setCredited(friend, id, true);
		const published = await publish('Credited');
		await shared.creditOn(owner, published, id);
		await expect(mappersOf(surreal, published)).resolves.toEqual([
			{ id: friend.id, name: 'friend' }
		]);
		await expect(shared.creditOn(friend, published, id)).rejects.toMatchObject({ status: 403 });
		await shared.removeCredit(friend, published);
		await expect(mappersOf(surreal, published)).resolves.toEqual([]);
	});

	it('forgets an account that is deleted', async () => {
		const id = await createShared('Deleted');
		const leaving = await createUser('leaving');
		await shared.join(leaving, await shared.renewLink(owner, id));
		await shared.setCredited(leaving, id, true);
		const published = await publish('Deleted');
		await shared.creditOn(owner, published, id);
		const tab = new Tab(leaving, id);
		await tab.connect();
		await levels.removeAllOf(leaving.id);
		await shared.removeAllOf(leaving.id);
		await tab.readUntil('ended');
		await expect(mappersOf(surreal, published)).resolves.toEqual([]);
		const { people } = await shared.details(owner, id);
		expect(people.map(({ name }) => name)).toEqual(['owner', 'friend']);
	});
});
