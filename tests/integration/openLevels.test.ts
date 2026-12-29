/** Levels in progress that others may watch: opening them, watching, and everything that ends it. */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { surql, type Surreal } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { insert } from '#lib/editor/operations.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { Friends } from '#lib/server/friends/friends.ts';
import { levelRecord, userRecord } from '#lib/server/levels/levelRecords.ts';
import { LevelService } from '#lib/server/levels/levelService.ts';
import { listOpenLevels } from '#lib/server/sharing/openLevelList.ts';
import {
	createOpenLevelReport,
	setOpenLevelModeration
} from '#lib/server/sharing/openLevelModeration.ts';
import { openLevelRecord } from '#lib/server/sharing/openLevelRecords.ts';
import { SectionComments } from '#lib/server/sharing/sectionComments.ts';
import { progressRecordOf, unpackedContent } from '#lib/server/sharing/sharedRecords.ts';
import { ViewerConnections } from '#lib/server/sharing/viewerConnections.ts';
import { blockSongOfLevel } from '#lib/server/songs/songBlocks.ts';
import { createFileStorage } from '#lib/server/storage/blobStorage.ts';
import { subjectFromAddress } from '#lib/server/takedowns/forms.ts';
import { Staydown } from '#lib/server/takedowns/staydown.ts';
import { viewerLimits, type ViewerEvent } from '#lib/shared/openLevels.ts';
import type { NewSectionComment } from '#lib/shared/sectionComments.ts';
import { SharedSession } from '#lib/sharing/session.ts';
import { changeBetween } from '#lib/sharing/sharedLevel.ts';
import { createLevelUpload, ownSong } from '../support/levelFixture';
import { createSharing } from '../support/sharing';
import { makeSong } from '../support/songs';
import { claim, claimant, counterNotice, createTakedownWorld } from '../support/takedownWorld';
import { createTestDatabase } from '../support/testDatabase';

type Sharing = ReturnType<typeof createSharing>;

let surreal: Surreal;
let removeDatabase: () => Promise<void>;
let directory: string;
let service: LevelService;
let sharing: Sharing;
let levels: Sharing['levels'];
let shared: Sharing['shared'];
let open: Sharing['open'];
let viewers: ViewerConnections;
let comments: SectionComments;
let friends: Friends;
let owner: SessionUser;
let friend: SessionUser;
let guest: SessionUser;
let admin: SessionUser;

async function createUser(name: string, role = 'user'): Promise<SessionUser> {
	const user = { name, email: `${name}@example.org`, role, emailVerified: true };
	const stored = { ...user, suspended: false, createdAt: new Date(), updatedAt: new Date() };
	await surreal.query(surql`CREATE ${userRecord(name)} CONTENT ${stored}`);
	return { ...user, id: name, suspended: false };
}

function createLevel(songName: string): Promise<string> {
	return sharing.createLevel(owner, songName);
}

function openLevel(songName: string, audience: 'link' | 'everybody' = 'link') {
	return sharing.openLevel(owner, songName, audience);
}

/** As a moderator does it, with the address of a published level that has the song. */
async function blockSong(songName: string): Promise<void> {
	const targetId = await publish(songName);
	await blockSongOfLevel(surreal, { admin, targetId, note: 'Not allowed' });
}

function publish(title: string, visibility: 'public' | 'draft' = 'public'): Promise<string> {
	const details = { title, description: '', tags: [], visibility, ...ownSong };
	return service.publish(owner, details, createLevelUpload({ songName: title }));
}

/** One browser that watches. */
class Watcher {
	readonly events: ViewerEvent[] = [];
	isClosed = false;
	session: SharedSession | undefined;
	received = '';
	private reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
	private unread = '';

	constructor(
		readonly openLevelId: string,
		readonly user?: SessionUser
	) {}

	async connect(address = '192.0.2.1'): Promise<void> {
		const level = await open.watched(this.openLevelId, this.user);
		const room = await open.roomOf(level);
		const blocked = await open.blockedFor(this.user);
		const isStillOpen = async () => (await open.find(this.openLevelId, this.user)) !== undefined;
		const response = viewers.open(room, { address, blocked, revision: -1, isStillOpen });
		this.reader = (response.body as ReadableStream<Uint8Array>).getReader();
		await this.readUntil('people');
	}

	async disconnect(): Promise<void> {
		await this.reader?.cancel();
	}

	async readUntil(kind: ViewerEvent['kind']): Promise<ViewerEvent> {
		for (;;) {
			const event = await this.next();
			if (event === undefined) throw new Error('The connection was closed');
			if (event.kind === kind) return event;
		}
	}

	async readToEnd(): Promise<ViewerEvent> {
		while ((await this.next()) !== undefined);
		return this.events[this.events.length - 1];
	}

	private async next(): Promise<ViewerEvent | undefined> {
		while (!this.unread.includes('\n\n')) {
			const { done, value } = await (this.reader as ReadableStreamDefaultReader<Uint8Array>).read();
			if (done) return undefined;
			const text = new TextDecoder().decode(value);
			this.received += text;
			this.unread += text;
		}
		const end = this.unread.indexOf('\n\n');
		const text = this.unread.slice(0, end);
		this.unread = this.unread.slice(end + 2);
		if (!text.startsWith('data: ')) return this.next();
		return this.take(JSON.parse(text.slice(6)) as ViewerEvent);
	}

	private async take(event: ViewerEvent): Promise<ViewerEvent> {
		this.events.push(event);
		if (event.kind === 'start' && event.content !== undefined) {
			const content = await unpackedContent(Buffer.from(event.content, 'base64'));
			this.session = new SharedSession('viewer', content.shared, event.revision);
		}
		if (event.kind === 'change') this.session?.receive(event.change);
		return event;
	}

	get beats(): number[] {
		const { level } = (this.session as SharedSession).view;
		return level.difficulties[0].beatmap.notes.map(({ beat }) => beat);
	}
}

async function watch(openLevelId: string, user?: SessionUser): Promise<Watcher> {
	const watcher = new Watcher(openLevelId, user);
	await watcher.connect();
	return watcher;
}

/** What a mapper's browser does when they place a note. */
async function placeNote(id: string, beat: number): Promise<void> {
	const room = await shared.rooms.open(id);
	const client = crypto.randomUUID().replaceAll('-', '');
	const session = new SharedSession(client, room.shared, room.revision);
	const { level } = session.view;
	const note = { beat, x: 2, y: 1, color: 1, direction: 0, angleOffset: 0 };
	const [first, ...others] = level.difficulties;
	const { beatmap } = insert(first.beatmap, 'notes', [note]);
	const made = changeBetween(session.view, {
		...level,
		difficulties: [{ ...first, beatmap }, ...others]
	});
	session.add(made.operations, made.shared);
	await room.submit(owner.id, client, session.unconfirmed);
}

/** Nothing of an open level is left for strangers, and whoever was watching is told and sent away. */
async function expectEnded(watcher: Watcher, message: string): Promise<void> {
	const last = await watcher.readToEnd();
	expect(last).toEqual({ kind: 'ended', message });
	await expect(open.watched(watcher.openLevelId, undefined)).rejects.toMatchObject({ status: 404 });
}

const notShown = 'This level is not shown any more.';

beforeAll(async () => {
	({ surreal, remove: removeDatabase } = await createTestDatabase());
	await runMigrations(surreal);
	directory = await mkdtemp(join(tmpdir(), 'autochart-open-'));
	const storage = createFileStorage(directory);
	const staydown = new Staydown(surreal, () => new Date());
	service = new LevelService(surreal, storage, staydown);
	sharing = createSharing(surreal, storage, service);
	({ levels, shared, open } = sharing);
	viewers = new ViewerConnections();
	comments = new SectionComments(surreal, shared);
	friends = new Friends(surreal);
	owner = await createUser('owner');
	friend = await createUser('friend');
	guest = await createUser('guest');
	admin = await createUser('admin', 'admin');
	await friends.request(owner.id, friend.id);
	await friends.accept(friend.id, owner.id);
});

afterAll(async () => {
	await removeDatabase();
	await rm(directory, { recursive: true, force: true });
});

describe('opening a level to viewers', () => {
	it('is off until the owner does it, and only the owner can', async () => {
		const id = await createLevel('Closed');
		await expect(open.viewingOf(id)).resolves.toMatchObject({
			audience: 'nobody',
			openLevelId: ''
		});
		await shared.addFriend(owner, id, friend.id);
		await expect(open.open(friend, id, 'link', ownSong)).rejects.toMatchObject({ status: 403 });
		await expect(open.open(guest, id, 'link', ownSong)).rejects.toMatchObject({ status: 404 });
		await expect(open.setAudience(owner, id, 'link')).rejects.toMatchObject({ status: 409 });
		await open.open(owner, id, 'link', ownSong);
		const viewing = await open.viewingOf(id);
		expect(viewing).toMatchObject({ audience: 'link', songLicence: 'own', refusal: '' });
		expect(viewing.openLevelId).not.toBe(id);
		await expect(open.setAudience(friend, id, 'nobody')).rejects.toMatchObject({ status: 403 });
	});

	it('refuses a blocked song', async () => {
		const id = await createLevel('Blocked before');
		await blockSong('Blocked before');
		await expect(open.open(owner, id, 'link', ownSong)).rejects.toMatchObject({ status: 451 });
		await expect(open.viewingOf(id)).resolves.toMatchObject({ audience: 'nobody' });
	});

	it('keeps its address when it is closed and opened again', async () => {
		const { id, openLevelId } = await openLevel('Again');
		await open.setAudience(owner, id, 'nobody');
		await expect(open.setAudience(owner, id, 'link')).rejects.toMatchObject({ status: 409 });
		await open.open(owner, id, 'link', ownSong);
		await expect(open.viewingOf(id)).resolves.toMatchObject({ openLevelId });
	});

	it('lists only what everybody may watch, live ones first', async () => {
		await openLevel('Only by link');
		const older = await openLevel('Listed and live', 'everybody');
		const newer = await openLevel('Listed later', 'everybody');
		const live = new Map([[older.id, 3]]);
		const { levels: listed } = await listOpenLevels(surreal, live, 1);
		expect(listed.map(({ id, isLive, viewerCount }) => [id, isLive, viewerCount])).toEqual([
			[older.openLevelId, true, 3],
			[newer.openLevelId, false, 0]
		]);
		expect(JSON.stringify(listed)).not.toContain(older.id);
		await open.setAudience(owner, older.id, 'link');
		await open.setAudience(owner, newer.id, 'nobody');
		await expect(listOpenLevels(surreal, live, 1)).resolves.toMatchObject({ levels: [] });
	});

	it('filters the list by words and difficulty', async () => {
		const wanted = await openLevel('Quartz Harbour', 'everybody');
		await openLevel('Velvet Road', 'everybody');
		const found = async (text: string, difficulty: string) => {
			const filters = { text, difficulty };
			const { levels } = await listOpenLevels(surreal, new Map(), 1, filters);
			return levels.map(({ id }) => id);
		};

		await expect(found('quartz harb', '')).resolves.toEqual([wanted.openLevelId]);
		await expect(found('quartz velvet', '')).resolves.toEqual([]);
		await expect(found('quartz', 'Easy')).resolves.toEqual([]);
	});
});

describe('watching', () => {
	it('shows what the mappers do, without an account', async () => {
		const { id, openLevelId } = await openLevel('Watched');
		const watcher = await watch(openLevelId);
		expect(watcher.beats).toHaveLength(40);
		await placeNote(id, 60.5);
		await watcher.readUntil('change');
		expect(watcher.beats).toContain(60.5);
		const room = await shared.rooms.open(id);
		expect(room.crowd.size).toBe(1);
		await watcher.disconnect();
		expect(room.crowd.size).toBe(0);
	});

	it('tells viewers neither the invite link nor accounts nor ids of the mappers', async () => {
		const { id, openLevelId } = await openLevel('Private things');
		await shared.addFriend(owner, id, friend.id);
		const token = await shared.renewLink(owner, id);
		const watcher = await watch(openLevelId, guest);
		await placeNote(id, 61.5);
		await watcher.readUntil('change');
		const change = watcher.events.find((event) => event.kind === 'change');
		const { shared: content } = await unpackedContent(
			Buffer.from(String((watcher.events[0] as { content?: string }).content), 'base64')
		);
		for (const secret of [token, owner.email, friend.email, id]) {
			expect(watcher.received).not.toContain(secret);
			expect(JSON.stringify(content.tree)).not.toContain(secret);
		}
		expect(JSON.stringify(change)).not.toContain(`"${owner.id}"`);
		await watcher.disconnect();
	});

	it('gives no viewer the rights of a mapper', async () => {
		const { id, openLevelId } = await openLevel('Read only');
		await expect(shared.access(guest, openLevelId)).rejects.toMatchObject({ status: 404 });
		await expect(shared.access(guest, id)).rejects.toMatchObject({ status: 404 });
	});

	it('has places for so many from one address and in one level', async () => {
		const { openLevelId } = await openLevel('Crowded');
		const crowd = Array.from({ length: viewerLimits.perAddress }, () => new Watcher(openLevelId));
		for (const watcher of crowd) await watcher.connect('192.0.2.7');
		const next = new Watcher(openLevelId);
		await expect(next.connect('192.0.2.7')).rejects.toMatchObject({ status: 429 });
		const rest = viewerLimits.perLevel - viewerLimits.perAddress;
		const others = Array.from({ length: rest }, () => new Watcher(openLevelId));
		for (const [index, watcher] of others.entries()) await watcher.connect(`198.51.100.${index}`);
		await expect(next.connect('192.0.2.8')).rejects.toMatchObject({ status: 429 });
		await Promise.all([...crowd, ...others].map((watcher) => watcher.disconnect()));
		await next.connect('192.0.2.7');
		await next.disconnect();
	});
});

describe('the end of viewing', () => {
	it('comes when the owner turns it off, also for the song', async () => {
		const { id, openLevelId } = await openLevel('Turned off');
		const watcher = await watch(openLevelId);
		const level = await open.watched(openLevelId, undefined);
		const kept = await levels.song(owner, id);
		expect(Buffer.from(await open.song(level)).equals(Buffer.from(kept as Uint8Array))).toBe(true);
		await open.setAudience(owner, id, 'nobody');
		await expectEnded(watcher, notShown);
		const stored = await queryFirst<Record<string, unknown>>(
			surreal,
			surql`SELECT songHash, openedAt FROM ${openLevelRecord(openLevelId)}`
		);
		expect(stored?.songHash).toBeUndefined();
	});

	it('comes when a moderator hides it, which settles the reports and is logged', async () => {
		const { id, openLevelId } = await openLevel('Reported', 'everybody');
		const watcher = await watch(openLevelId);
		const level = await open.watched(openLevelId, undefined);
		const report = { reason: 'offensive' as const, details: 'Look', contactAddress: undefined };
		await createOpenLevelReport(surreal, level, report, guest.id);
		const decision = { admin, targetId: openLevelId, note: 'Against the rules' };
		await setOpenLevelModeration(surreal, decision, 'hidden');
		await open.closeForbidden();
		await expectEnded(watcher, notShown);
		await expect(open.open(owner, id, 'link', ownSong)).rejects.toMatchObject({ status: 403 });
		await expect(open.find(openLevelId, admin)).resolves.toMatchObject({ moderation: 'hidden' });
		const [settled] = await queryRows(surreal, surql`SELECT * FROM openLevelReport`);
		expect(settled).toMatchObject({ status: 'resolved', outcome: 'hidden' });
		const [logged] = await queryRows(
			surreal,
			surql`SELECT * FROM moderationLog WHERE action = 'hide unfinished level'`
		);
		expect(logged).toMatchObject({ targetLabel: 'Reported', actorName: 'admin' });
		await setOpenLevelModeration(surreal, decision, 'visible');
		await open.open(owner, id, 'link', ownSong);
	});

	it('comes when the song is blocked', async () => {
		const { openLevelId } = await openLevel('Blocked later');
		const watcher = await watch(openLevelId);
		await blockSong('Blocked later');
		await expect(open.watched(openLevelId, undefined)).rejects.toMatchObject({ status: 404 });
		await open.closeForbidden();
		await expectEnded(watcher, notShown);
	});

	it('comes when the owner is suspended', async () => {
		const { openLevelId } = await openLevel('Suspended');
		const watcher = await watch(openLevelId);
		await surreal.query(surql`UPDATE ${userRecord(owner.id)} SET suspended = true`);
		await expect(open.watched(openLevelId, undefined)).rejects.toMatchObject({ status: 404 });
		await open.closeForbidden();
		await surreal.query(surql`UPDATE ${userRecord(owner.id)} SET suspended = false`);
		await expectEnded(watcher, notShown);
	});

	it('comes with another song, which needs the statement again', async () => {
		const { id, openLevelId } = await openLevel('First song');
		const watcher = await watch(openLevelId);
		await levels.keepSong(owner, id, makeSong('Second song'));
		await expect(open.watched(openLevelId, undefined)).rejects.toMatchObject({ status: 404 });
		await open.closeForbidden();
		await expectEnded(watcher, notShown);
		await expect(open.setAudience(owner, id, 'link')).rejects.toMatchObject({ status: 409 });
		await open.open(owner, id, 'link', ownSong);
		await expect(open.watched(openLevelId, undefined)).resolves.toMatchObject({ id: openLevelId });
	});

	it('comes with publishing, after which the address leads to the level', async () => {
		const { id, openLevelId } = await openLevel('Finished');
		const watcher = await watch(openLevelId);
		const draftId = await publish('Finished', 'draft');
		await shared.creditOn(owner, draftId, id);
		await open.finish(draftId);
		await expect(open.watched(openLevelId, undefined)).resolves.toBeDefined();
		await surreal.query(surql`UPDATE ${levelRecord(draftId)} SET visibility = 'public'`);
		await open.finish(draftId);
		await expectEnded(watcher, 'This level is finished.');
		await expect(open.successorOf(openLevelId)).resolves.toBe(draftId);
		await open.closeDeleted(owner, id);
		await levels.remove(owner, id);
		await expect(open.successorOf(openLevelId)).resolves.toBe(draftId);
		await surreal.query(surql`UPDATE ${levelRecord(draftId)} SET visibility = 'unlisted'`);
		await expect(open.successorOf(openLevelId)).resolves.toBe('');
	});

	it('lets several finished levels be deleted without losing their addresses', async () => {
		for (const title of ['One of two', 'Two of two']) {
			const { id, openLevelId } = await openLevel(title);
			const publishedId = await publish(title);
			await shared.creditOn(owner, publishedId, id);
			await open.finish(publishedId);
			await levels.remove(owner, id);
			await expect(open.successorOf(openLevelId)).resolves.toBe(publishedId);
		}
	});

	it('comes with the deletion of the account', async () => {
		const leaver = await createUser('leavingOwner');
		const { openLevelId } = await sharing.openLevel(leaver, 'Left');
		const watcher = await watch(openLevelId);
		await open.removeAllOf(leaver.id);
		await levels.removeAllOf(leaver.id);
		await expectEnded(watcher, 'This level was deleted.');
		await expect(open.successorOf(openLevelId)).resolves.toBe('');
	});

	it('comes with deleting, after which nothing is left', async () => {
		const { id, openLevelId } = await openLevel('Deleted');
		const watcher = await watch(openLevelId);
		await open.closeDeleted(guest, id);
		await expect(open.watched(openLevelId, undefined)).resolves.toBeDefined();
		await open.closeDeleted(owner, id);
		await levels.remove(owner, id);
		await expectEnded(watcher, 'This level was deleted.');
		await expect(open.successorOf(openLevelId)).resolves.toBe('');
		await expect(
			queryRows(surreal, surql`SELECT * FROM openLevel WHERE id = ${openLevelRecord(openLevelId)}`)
		).resolves.toEqual([]);
	});
});

describe('a copyright notice', () => {
	it('ends the viewing at once, and a counter-notice lets the owner open it again', async () => {
		const world = await createTakedownWorld();
		const uploader = await world.createUser('uploader');
		const { open: openHere } = world.sharing;
		const { id, openLevelId } = await world.sharing.openLevel(uploader, 'Noticed');
		const room = await openHere.roomOf(await openHere.watched(openLevelId, undefined));
		let isClosed = false;
		const viewer = { blocked: new Set<string>(), write: () => {}, close: () => (isClosed = true) };
		room.watch(viewer, -1);

		await world.report(openLevelId, claimant(), 'openLevel');

		expect(isClosed).toBe(true);
		await expect(openHere.watched(openLevelId, undefined)).rejects.toMatchObject({ status: 404 });
		await expect(openHere.open(uploader, id, 'link', ownSong)).rejects.toMatchObject({
			status: 403
		});
		await expect(world.sharing.createLevel(uploader, 'Noticed')).rejects.toMatchObject({
			status: 451
		});

		await world.takedowns.counter(
			await world.mailedToken(uploader.email, 'uploader'),
			counterNotice
		);
		world.setTime('2030-01-22T12:00:00Z');
		await world.takedowns.runJob();
		await expect(openHere.watched(openLevelId, undefined)).rejects.toMatchObject({ status: 404 });
		await openHere.open(uploader, id, 'link', ownSong);
		await world.close();
	});

	it('that becomes final takes the song out of the unfinished level', async () => {
		const world = await createTakedownWorld();
		const uploader = await world.createUser('uploader');
		const { id, openLevelId } = await world.sharing.openLevel(uploader, 'Final');
		await world.report(openLevelId, claimant(), 'openLevel');
		world.setTime('2030-08-01T12:00:00Z');
		await world.takedowns.runJob();
		await expect(world.sharing.levels.song(uploader, id)).resolves.toBeUndefined();
		await expect(world.sharing.levels.content(uploader, id)).resolves.toBeDefined();
		await world.close();
	});

	it('takes the address that viewers have', () => {
		const id = 'a1'.repeat(16);
		const reference = { kind: 'openLevel', id };
		expect(subjectFromAddress(`https://levels.example.org/watch/${id}`)).toEqual(reference);
		expect(() => subjectFromAddress('/watch/short')).toThrow('address');
	});

	it('is not possible about a level that nobody can watch', async () => {
		const world = await createTakedownWorld();
		const uploader = await world.createUser('uploader');
		const { id, openLevelId } = await world.sharing.openLevel(uploader, 'Closed again');
		await world.sharing.open.setAudience(uploader, id, 'nobody');
		const notice = { claimant: claimant(), claim, levelId: openLevelId };
		await expect(
			world.takedowns.submit({ ...notice, subjectKind: 'openLevel' })
		).rejects.toMatchObject({ status: 404 });
		await world.close();
	});
});

const said: NewSectionComment = {
	parentId: '',
	difficulty: 'Standard/Expert',
	startSeconds: 4,
	endSeconds: 6.5,
	text: 'This jump is hard to read'
};

describe('comments on sections', () => {
	it('reach viewers and mappers live, with answers', async () => {
		const { id, openLevelId } = await openLevel('Commented');
		const watcher = await watch(openLevelId);
		const comment = await comments.add(guest, id, false, said);
		expect(comment).toMatchObject({ startSeconds: 4, endSeconds: 6.5, isMapper: false });
		await expect(watcher.readUntil('comment')).resolves.toMatchObject({
			comment: { id: comment.id }
		});
		const answer = { ...said, parentId: comment.id, startSeconds: 20, endSeconds: 21, text: 'Yes' };
		const answered = await comments.add(owner, id, true, answer);
		expect(answered).toMatchObject({ parentId: comment.id, startSeconds: 4, isMapper: true });
		const nested = { ...said, parentId: answered.id };
		await expect(comments.add(guest, id, false, nested)).rejects.toMatchObject({ status: 404 });
		const missing = { ...said, difficulty: 'Standard/Easy' };
		await expect(comments.add(guest, id, false, missing)).rejects.toMatchObject({ status: 409 });
		await watcher.disconnect();
	});

	it('can be marked as done and hidden by the mappers', async () => {
		const { id, openLevelId } = await openLevel('Settled');
		const comment = await comments.add(guest, id, false, said);
		await comments.add(owner, id, true, { ...said, parentId: comment.id, text: 'Fixed' });
		const watcher = await watch(openLevelId);
		await comments.setDone(id, comment.id, true);
		await expect(watcher.readUntil('comment')).resolves.toMatchObject({
			comment: { isDone: true }
		});
		await comments.setHidden(id, comment.id, true);
		await watcher.readUntil('commentGone');
		const forViewers = await comments.list(id, { user: undefined, isMapper: false });
		expect(forViewers).toEqual([]);
		await expect(comments.list(id, { user: owner, isMapper: true })).resolves.toHaveLength(2);
		await comments.setHidden(id, comment.id, false);
		await expect(comments.list(id, { user: guest, isMapper: false })).resolves.toHaveLength(2);
		await watcher.disconnect();
	});

	it('are deleted by their author or a moderator, with the answers', async () => {
		const { id } = await openLevel('Taken back');
		const comment = await comments.add(guest, id, false, said);
		await comments.add(owner, id, true, { ...said, parentId: comment.id, text: 'Why?' });
		await expect(comments.remove(friend, id, comment.id, '')).rejects.toMatchObject({
			status: 403
		});
		await expect(comments.remove(owner, id, comment.id, '')).rejects.toMatchObject({ status: 403 });
		await comments.remove(guest, id, comment.id, '');
		await expect(comments.list(id, { user: owner, isMapper: true })).resolves.toEqual([]);
		const other = await comments.add(guest, id, false, said);
		await comments.remove(admin, id, other.id, 'Taken back');
		const logged = await queryRows(
			surreal,
			surql`SELECT * FROM moderationLog WHERE targetLabel = 'Taken back'`
		);
		expect(logged).toHaveLength(1);
	});

	it('are not possible between people of whom one blocked the other', async () => {
		const { id, openLevelId } = await openLevel('Blocked people');
		const pest = await createUser('pest');
		const earlier = await comments.add(pest, id, false, said);
		await friends.block(guest.id, pest.id);
		const seen = await comments.list(id, { user: guest, isMapper: false });
		expect(seen).toEqual([]);
		const answer = { ...said, parentId: earlier.id };
		await expect(comments.add(guest, id, false, answer)).rejects.toMatchObject({ status: 403 });
		await friends.block(owner.id, pest.id);
		await expect(comments.add(pest, id, false, said)).rejects.toMatchObject({ status: 403 });
		const watcher = await watch(openLevelId, guest);
		expect(watcher.events.some(({ kind }) => kind === 'comment')).toBe(false);
		await watcher.disconnect();
	});

	it('go with the account of their author, but not with a deleted difficulty', async () => {
		const { id } = await openLevel('Lasting');
		const leaver = await createUser('leaver');
		await comments.add(leaver, id, false, said);
		await comments.add(guest, id, false, said);
		const room = await shared.rooms.open(id);
		const client = crypto.randomUUID().replaceAll('-', '');
		const session = new SharedSession(client, room.shared, room.revision);
		const { level } = session.view;
		const difficulties = [{ ...level.difficulties[0], name: 'Hard' }];
		const made = changeBetween(session.view, { ...level, difficulties });
		session.add(made.operations, made.shared);
		await room.submit(owner.id, client, session.unconfirmed);
		await comments.removeCommentsOf(leaver.id);
		const left = await comments.list(id, { user: guest, isMapper: false });
		expect(left).toMatchObject([{ authorId: guest.id, difficulty: 'Standard/Expert' }]);
	});

	it('stay with the unfinished level after publishing and end with it', async () => {
		const { id } = await openLevel('Published with comments');
		await comments.add(guest, id, false, said);
		const publishedId = await publish('Published with comments');
		await shared.creditOn(owner, publishedId, id);
		await open.finish(publishedId);
		await expect(comments.list(id, { user: owner, isMapper: true })).resolves.toHaveLength(1);
		await levels.remove(owner, id);
		await expect(
			queryRows(surreal, surql`SELECT * FROM sectionComment WHERE level = ${progressRecordOf(id)}`)
		).resolves.toEqual([]);
	});
});
