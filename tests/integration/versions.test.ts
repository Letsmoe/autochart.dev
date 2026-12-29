import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { surql, type Surreal } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { insert } from '#lib/editor/operations.ts';
import type { Level } from '#lib/level/index.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryRows } from '#lib/server/db/client.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { Friends } from '#lib/server/friends/friends.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { LevelService } from '#lib/server/levels/levelService.ts';
import { LevelsInProgress } from '#lib/server/levels/levelsInProgress.ts';
import { ProgressSongs } from '#lib/server/levels/progressSongs.ts';
import { OpenLevels } from '#lib/server/sharing/openLevels.ts';
import { Rooms } from '#lib/server/sharing/rooms.ts';
import { SharedLevels } from '#lib/server/sharing/sharedLevels.ts';
import { AccountSongFiles } from '#lib/server/songs/accountSongFiles.ts';
import { createFileStorage } from '#lib/server/storage/blobStorage.ts';
import { Staydown } from '#lib/server/takedowns/staydown.ts';
import { ProgressVersions } from '#lib/server/versions/progressVersions.ts';
import { PublishedVersions } from '#lib/server/versions/publishedVersions.ts';
import { limitVersionBytes } from '#lib/server/versions/versionRecords.ts';
import { newProgressId } from '#lib/shared/levelsInProgress.ts';
import { versionLimits, type VersionReason } from '#lib/shared/versions.ts';
import { SharedSession } from '#lib/sharing/session.ts';
import { changeBetween } from '#lib/sharing/sharedLevel.ts';
import { packVersion, unpackVersion } from '#lib/versions/content.ts';
import { createLevelUpload, ownSong, type FixtureOptions } from '../support/levelFixture';
import { makeSong } from '../support/songs';
import { createTestDatabase } from '../support/testDatabase';

let surreal: Surreal;
let removeDatabase: () => Promise<void>;
let directory: string;
let service: LevelService;
let rooms: Rooms;
let levels: LevelsInProgress;
let shared: SharedLevels;
let open: OpenLevels;
let versions: ProgressVersions;
let published: PublishedVersions;
let owner: SessionUser;
let friend: SessionUser;
let stranger: SessionUser;

const details = {
	title: 'Published',
	description: '',
	tags: [],
	visibility: 'public' as const,
	...ownSong
};

async function createUser(name: string): Promise<SessionUser> {
	const user = { name, email: `${name}@example.org`, role: 'user', emailVerified: true };
	const stored = { ...user, suspended: false, createdAt: new Date(), updatedAt: new Date() };
	await surreal.query(surql`CREATE ${userRecord(name)} CONTENT ${stored}`);
	return { ...user, id: name, suspended: false };
}

async function createLevel(songName: string, user: SessionUser = owner): Promise<string> {
	const id = newProgressId();
	const upload = { content: createLevelUpload({ songName }), cover: undefined, publishedId: '' };
	await levels.save(user, id, { ...upload, basedOn: 0 });
	await levels.keepSong(user, id, makeSong(songName));
	return id;
}

async function levelOf(options: FixtureOptions): Promise<Level> {
	return unpackVersion(createLevelUpload(options));
}

interface VersionOptions {
	name?: string;
	reason?: VersionReason;
	createdAt?: Date;
}

async function addVersion(
	levelId: string,
	noteCount: number,
	options: VersionOptions = {}
): Promise<void> {
	const { name = '', reason = 'session', createdAt = new Date() } = options;
	const content = await packVersion(await levelOf({ noteCount }));
	await versions.add(levelId, { name, reason, content, createdAt });
}

async function countsOf(levelId: string): Promise<number[]> {
	return (await versions.list(levelId)).map(({ noteCount }) => noteCount);
}

async function storedCount(): Promise<number> {
	const rows = await queryRows<number>(surreal, surql`SELECT VALUE noteCount FROM progressVersion`);
	return rows.length;
}

beforeAll(async () => {
	({ surreal, remove: removeDatabase } = await createTestDatabase());
	await runMigrations(surreal);
	directory = await mkdtemp(join(tmpdir(), 'autochart-versions-'));
	const storage = createFileStorage(directory);
	service = new LevelService(surreal, storage, new Staydown(surreal, () => new Date()));
	versions = new ProgressVersions(surreal);
	rooms = new Rooms(surreal, (id, before, after) => versions.noticeSharedChange(id, before, after));
	const files = new AccountSongFiles(surreal, storage);
	const songs = new ProgressSongs(surreal, files, (hash) => service.isSongRefused(hash));
	levels = new LevelsInProgress(surreal, songs, (id) => rooms.save(id));
	shared = new SharedLevels(surreal, rooms);
	open = new OpenLevels(surreal, shared, levels, service);
	published = new PublishedVersions(surreal, storage, service);
	owner = await createUser('owner');
	friend = await createUser('friend');
	stranger = await createUser('stranger');
	const friends = new Friends(surreal);
	await friends.request(owner.id, friend.id);
	await friends.accept(friend.id, owner.id);
});

afterAll(async () => {
	await removeDatabase();
	await rm(directory, { recursive: true, force: true });
});

describe('versions of a level in progress', () => {
	it('are listed newest first and hold the charts without song and cover', async () => {
		const id = await createLevel('Listed');
		await addVersion(id, 10, { createdAt: new Date('2026-01-01T12:00:00Z') });
		await addVersion(id, 20, { name: 'Before the drop', reason: 'named' });

		const [newest, oldest] = await versions.list(id);

		expect(newest).toMatchObject({ name: 'Before the drop', noteCount: 20 });
		expect(oldest).toMatchObject({ name: '', noteCount: 10 });
		const level = await unpackVersion(await versions.content(id, oldest.id));
		expect(level.difficulties[0].beatmap.notes).toHaveLength(10);
		expect(level.files.size).toBe(0);
	});

	it('leave out the same state twice in a row, unless it is named', async () => {
		const id = await createLevel('Twice');
		await addVersion(id, 10);
		await addVersion(id, 10);
		await addVersion(id, 10, { name: 'Kept', reason: 'named' });
		expect(await countsOf(id)).toEqual([10, 10]);
	});

	it('are thinned out, and only so many get a name', async () => {
		const id = await createLevel('Many');
		const start = Date.parse('2026-02-01T12:00:00Z');
		for (let index = 0; index < 14; index++) {
			await addVersion(id, index + 1, { createdAt: new Date(start + index * 1000) });
		}
		expect(await countsOf(id)).toHaveLength(versionLimits.newestAutomatic);
		for (let index = 0; index < versionLimits.namedPerLevel; index++) {
			await addVersion(id, 1, { name: `Name ${index}`, reason: 'named' });
		}
		await expect(addVersion(id, 1, { name: 'More', reason: 'named' })).rejects.toMatchObject({
			status: 507
		});
	});

	it('give up the oldest automatic ones when an account is out of room', async () => {
		const other = await createUser('full');
		const id = await createLevel('Room', other);
		await addVersion(id, 10, { createdAt: new Date('2026-01-01T12:00:00Z') });
		await addVersion(id, 20, { name: 'Stays', reason: 'named' });
		await addVersion(id, 30);

		await limitVersionBytes(surreal, other.id, 0);

		expect(await countsOf(id)).toEqual([20]);
	});

	it('are only for the owner of the level', async () => {
		const id = await createLevel('Rights');
		await shared.addFriend(owner, id, friend.id);
		await expect(shared.requireOwner(owner, id)).resolves.toBeUndefined();
		await expect(shared.requireOwner(friend, id)).rejects.toMatchObject({ status: 403 });
		await expect(shared.requireOwner(stranger, id)).rejects.toMatchObject({ status: 404 });
	});

	it('cannot be read through another level', async () => {
		const [id, other] = [await createLevel('Mine'), await createLevel('Other')];
		await addVersion(id, 10);
		const [version] = await versions.list(id);
		await expect(versions.content(other, version.id)).rejects.toMatchObject({ status: 404 });
		await expect(versions.remove(other, version.id)).rejects.toMatchObject({ status: 404 });
		await versions.remove(id, version.id);
		expect(await versions.list(id)).toEqual([]);
	});

	it('are kept before another upload overwrites the stored level', async () => {
		const id = await createLevel('Headset');
		await versions.keepStored(id);
		expect(await countsOf(id)).toEqual([40]);
	});

	it('are kept while several people edit, before the first change', async () => {
		const id = await createLevel('Together');
		await shared.addFriend(owner, id, friend.id);
		const room = await rooms.open(id);
		const client = newProgressId();
		const session = new SharedSession(client, room.shared, room.revision);
		const { level } = session.view;
		const [first] = level.difficulties;
		const [note] = first.beatmap.notes;
		const { beatmap } = insert(first.beatmap, 'notes', [{ ...note, beat: 90.5 }]);
		const changed = { ...level, difficulties: [{ ...first, beatmap }] };
		const made = changeBetween(session.view, changed);
		session.add(made.operations, made.shared);

		await room.submit(friend.id, client, session.unconfirmed);

		expect(await countsOf(id)).toEqual([40]);
		expect(room.shared.level.difficulties[0].beatmap.notes).toHaveLength(41);
	});

	it('go with the level and with the account', async () => {
		const leaving = await createUser('leaving');
		const [first, second] = [await createLevel('A', leaving), await createLevel('B', leaving)];
		await addVersion(first, 10);
		await addVersion(second, 10);
		const before = await storedCount();

		await levels.remove(leaving, first);
		expect(await storedCount()).toBe(before - 1);
		await levels.removeAllOf(leaving.id);
		expect(await storedCount()).toBe(before - 2);
	});

	it('go when a notice against the open level becomes final', async () => {
		const id = await createLevel('Noticed');
		await addVersion(id, 10);
		await open.open(owner, id, 'link', ownSong);
		const { openLevelId } = await open.viewingOf(id);

		await open.purgeFiles(openLevelId);

		expect(await versions.list(id)).toEqual([]);
	});
});

describe('versions of a published level', () => {
	async function publishTwice(songName: string): Promise<string> {
		const first = createLevelUpload({ songName, noteCount: 10 });
		const id = await service.publish(owner, details, first);
		const second = createLevelUpload({ songName, noteCount: 20 });
		await service.replace(owner, id, details, second);
		return id;
	}

	it('are listed and given to the owner only', async () => {
		const id = await publishTwice('Public');

		const numbers = (await published.list(owner, id)).map(({ number }) => number);
		const level = await unpackVersion(await published.archive(owner, id, 1));

		expect(numbers).toEqual([2, 1]);
		expect(level.difficulties[0].beatmap.notes).toHaveLength(10);
		await expect(published.list(stranger, id)).rejects.toMatchObject({ status: 404 });
		await expect(published.archive(friend, id, 1)).rejects.toMatchObject({ status: 404 });
		await expect(published.archive(owner, id, 7)).rejects.toMatchObject({ status: 404 });
	});

	it('are refused for a level that is taken down', async () => {
		const id = await publishTwice('Down');
		await surreal.query(surql`UPDATE type::record('level', ${id}) SET takenDown = true`);
		await expect(published.list(owner, id)).rejects.toMatchObject({ status: 403 });
		await expect(published.archive(owner, id, 1)).rejects.toMatchObject({ status: 403 });
	});
});
