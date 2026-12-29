import { surql } from 'surrealdb';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryRows } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { setLevelModeration } from '#lib/server/moderation/moderation.ts';
import { listOpenReports } from '#lib/server/moderation/reportQueue.ts';
import { HeadsetPlaylists } from '#lib/server/playlists/headsetPlaylists.ts';
import { setPlaylistModeration } from '#lib/server/playlists/playlistDecision.ts';
import { canViewPlaylist, findPlaylist } from '#lib/server/playlists/playlistRecords.ts';
import { createPlaylistReport } from '#lib/server/playlists/playlistReports.ts';
import { PlaylistService } from '#lib/server/playlists/playlistService.ts';
import { createLevelUpload, ownSong } from '../support/levelFixture';
import { createTakedownWorld, siteAddress, type TakedownWorld } from '../support/takedownWorld';

let world: TakedownWorld;
let playlists: PlaylistService;
let headsetPlaylists: HeadsetPlaylists;
let mapper: SessionUser;
let owner: SessionUser;
let stranger: SessionUser;
let admin: SessionUser;

const details = { title: 'Warm up', description: '', visibility: 'public' as const };

function publish(songName: string, visibility: 'public' | 'unlisted' | 'draft' = 'public') {
	const fields = { title: songName, description: '', tags: [], visibility, ...ownSong };
	return world.levels.publish(mapper, fields, createLevelUpload({ songName }));
}

async function stored(id: string) {
	const playlist = await findPlaylist(world.surreal, id);
	if (!playlist) throw new Error('The playlist is gone');
	return playlist;
}

/** The titles of what a viewer is shown, and `undefined` for what is not available to the owner. */
async function titlesFor(id: string, viewer: SessionUser | undefined) {
	const entries = await playlists.entries(await stored(id), viewer);
	return entries.map((entry) => entry.level?.title);
}

async function linkHeadset(user: SessionUser) {
	const content = { owner: userRecord(user.id), tokenHash: crypto.randomUUID() };
	await world.surreal.query(surql`CREATE headset CONTENT ${content}`);
}

beforeAll(async () => {
	world = await createTakedownWorld();
	playlists = new PlaylistService(world.surreal);
	headsetPlaylists = new HeadsetPlaylists(world.surreal);
	mapper = await world.createUser('mapper');
	admin = await world.createUser('admin', 'admin');
});

beforeEach(async () => {
	owner = await world.createUser('owner');
	stranger = await world.createUser('stranger');
});

afterAll(async () => {
	await world.close();
});

describe('a playlist', () => {
	it('keeps its levels in order, each once, and lets only its owner change it', async () => {
		const id = await playlists.create(owner, details);
		const first = await publish('First');
		const second = await publish('Second');

		await playlists.addLevel(owner, id, first);
		await playlists.addLevel(owner, id, second);
		await playlists.addLevel(owner, id, first);
		expect(await titlesFor(id, owner)).toEqual(['First', 'Second']);

		await playlists.moveLevel(owner, id, second, -1);
		expect(await titlesFor(id, stranger)).toEqual(['Second', 'First']);

		await playlists.removeLevel(owner, id, second);
		expect(await titlesFor(id, owner)).toEqual(['First']);

		for (const attempt of [
			playlists.addLevel(stranger, id, second),
			playlists.removeLevel(stranger, id, first),
			playlists.change(stranger, id, details),
			playlists.delete(stranger, id)
		]) {
			await expect(attempt).rejects.toMatchObject({ status: 404 });
		}
	});

	it('never shows levels that are private, hidden or deleted', async () => {
		const id = await playlists.create(owner, details);
		const [kept, private_, hidden, deleted] = [
			await publish('Kept'),
			await publish('Private soon'),
			await publish('Hidden soon'),
			await publish('Deleted soon')
		];
		for (const levelId of [kept, private_, hidden, deleted]) {
			await playlists.addLevel(owner, id, levelId);
		}

		const fields = { title: 'Private soon', description: '', tags: [], ...ownSong };
		await world.levels.changeDetails(mapper, private_, { ...fields, visibility: 'draft' });
		await setLevelModeration(world.surreal, { admin, targetId: hidden, note: '' }, 'hidden');
		await world.levels.delete(mapper, deleted);

		expect(await titlesFor(id, owner)).toEqual(['Kept', undefined, undefined, undefined]);
		expect(await titlesFor(id, stranger)).toEqual(['Kept']);
		expect(await titlesFor(id, undefined)).toEqual(['Kept']);
		const [card] = await playlists.listOwn(owner.id);
		expect(card).toMatchObject({ levelCount: 1 });
		expect(card.covers).toHaveLength(1);
		await expect(playlists.addLevel(owner, id, hidden)).rejects.toMatchObject({ status: 404 });
	});

	it('for everyone does not list levels shared by link', async () => {
		const shared = await publish('By link', 'unlisted');
		const open = await playlists.create(owner, details);
		await expect(playlists.addLevel(owner, open, shared)).rejects.toMatchObject({ status: 409 });

		const linked = await playlists.create(owner, { ...details, visibility: 'unlisted' });
		await playlists.addLevel(owner, linked, shared);
		expect(await titlesFor(linked, stranger)).toEqual(['By link']);

		await playlists.change(owner, linked, details);
		expect(await titlesFor(linked, stranger)).toEqual([]);
	});

	it('is only found and opened as far as its visibility says', async () => {
		const level = await publish('Findable');
		const id = await playlists.create(owner, { ...details, title: 'Zebra stripes' });
		const search = () => playlists.search({ text: 'zebra', page: 1 });
		expect((await search()).playlists).toEqual([]);

		await playlists.addLevel(owner, id, level);
		expect((await search()).playlists.map((card) => card.id)).toEqual([id]);
		expect((await playlists.listPublicOf(owner.id)).map((card) => card.id)).toEqual([id]);

		await playlists.change(owner, id, { ...details, visibility: 'private' });
		expect((await search()).playlists).toEqual([]);
		expect(canViewPlaylist(await stored(id), stranger)).toBe(false);
		expect(canViewPlaylist(await stored(id), owner)).toBe(true);
	});

	it('refuses more than an account or a playlist holds', async () => {
		const full = await playlists.create(owner, details);
		const ids = Array.from({ length: 100 }, (_, index) => `missing${index}0000`);
		await world.surreal.query(
			surql`UPDATE playlist SET levels = ${ids}.map(|$id| type::record('level', $id))
				WHERE owner = ${userRecord(owner.id)}`
		);
		const level = await publish('One too many');
		await expect(playlists.addLevel(owner, full, level)).rejects.toMatchObject({ status: 409 });

		for (let count = 1; count < 50; count += 1) {
			await playlists.create(owner, details);
		}
		await expect(playlists.create(owner, details)).rejects.toMatchObject({ status: 409 });
	});
});

describe('moderation of playlists', () => {
	it('takes reports, hides the playlist from others and logs the decision', async () => {
		const id = await playlists.create(owner, { ...details, title: 'Rude words' });
		const report = { reason: 'offensive' as const, details: '', contactAddress: undefined };
		await createPlaylistReport(world.surreal, await stored(id), report, stranger.id);
		expect(await listOpenReports(world.surreal)).toEqual([
			expect.objectContaining({ kind: 'playlist', subjectId: id, subjectOwnerId: owner.id })
		]);

		await setPlaylistModeration(world.surreal, { admin, targetId: id, note: 'No' }, 'hidden');
		expect(canViewPlaylist(await stored(id), stranger)).toBe(false);
		expect(canViewPlaylist(await stored(id), owner)).toBe(true);
		expect(await listOpenReports(world.surreal)).toEqual([]);
		const logged = await queryRows<string>(
			world.surreal,
			surql`SELECT VALUE action FROM moderationLog WHERE targetId = ${id}`
		);
		expect(logged).toEqual(['hide playlist']);

		await setPlaylistModeration(world.surreal, { admin, targetId: id, note: '' }, 'removed');
		expect(canViewPlaylist(await stored(id), owner)).toBe(false);
		expect(await playlists.listOwn(owner.id)).toEqual([]);
		await expect(playlists.change(owner, id, details)).rejects.toMatchObject({ status: 403 });
	});

	it('hides what a suspended account wrote', async () => {
		const id = await playlists.create(owner, details);
		await playlists.addLevel(owner, id, await publish('Suspended list'));
		await world.surreal.query(surql`UPDATE ${userRecord(owner.id)} SET suspended = true`);

		expect(canViewPlaylist(await stored(id), stranger)).toBe(false);
		expect(await playlists.listPublicOf(owner.id)).toEqual([]);
	});
});

describe('playlists on headsets', () => {
	it('need a linked headset and carry only what may be downloaded', async () => {
		const id = await playlists.create(owner, details);
		const level = await publish('To the headset');
		await playlists.addLevel(owner, id, level);
		await expect(headsetPlaylists.add(stranger, id)).rejects.toMatchObject({ status: 409 });

		await linkHeadset(stranger);
		await headsetPlaylists.add(stranger, id);
		await headsetPlaylists.add(stranger, id);
		const [sent] = await headsetPlaylists.list(stranger.id, siteAddress);
		expect(sent).toMatchObject({ id, title: 'Warm up', owner: 'owner' });
		expect(sent.levels.map((entry) => entry.id)).toEqual([level]);
		expect(sent.levels[0].archiveUrl).toContain(`${siteAddress}/api/files/`);

		await playlists.change(owner, id, { ...details, visibility: 'private' });
		expect(await headsetPlaylists.list(stranger.id, siteAddress)).toEqual([]);
		await expect(headsetPlaylists.add(stranger, id)).rejects.toMatchObject({ status: 404 });
	});

	it('does not send an admin what only they may see', async () => {
		const id = await playlists.create(owner, { ...details, visibility: 'private' });
		await linkHeadset(admin);
		await expect(headsetPlaylists.add(admin, id)).rejects.toMatchObject({ status: 404 });
	});
});

describe('deleting an account', () => {
	it('removes its playlists, what others sent of them and its name on reports', async () => {
		const id = await playlists.create(owner, details);
		await linkHeadset(stranger);
		await headsetPlaylists.add(stranger, id);
		const other = await playlists.create(stranger, details);
		const report = { reason: 'spam' as const, details: '', contactAddress: 'a@example.org' };
		await createPlaylistReport(world.surreal, await stored(other), report, owner.id);

		await playlists.removeAllOf(owner.id);

		expect(await findPlaylist(world.surreal, id)).toBeUndefined();
		expect(await headsetPlaylists.has(stranger.id, id)).toBe(false);
		const [open] = await listOpenReports(world.surreal);
		expect(open).toMatchObject({ subjectId: other });
		expect(open.reporterName).toBeUndefined();
		expect(open.contactAddress).toBeUndefined();
	});
});
