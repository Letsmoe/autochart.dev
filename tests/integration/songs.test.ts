import { surql } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryRows } from '#lib/server/db/client.ts';
import { isSameRecording } from '#lib/server/songs/fingerprint.ts';
import { listenTo } from '#lib/server/songs/mediaTools.ts';
import {
	blockSongOfLevel,
	describeSongs,
	listStruckSongs,
	unblockSong
} from '#lib/server/songs/songBlocks.ts';
import { SongLibrary } from '#lib/server/songs/songLibrary.ts';
import { alteredCopy, makeSong } from '../support/songs';
import { claimant, createTakedownWorld, type TakedownWorld } from '../support/takedownWorld';

let world: TakedownWorld;
let admin: SessionUser;
let maker: SessionUser;

beforeAll(async () => {
	world = await createTakedownWorld();
	admin = await world.createUser('admin', 'admin');
	maker = await world.createUser('maker');
});

afterAll(async () => {
	await world.close();
});

async function songHash(levelId: string): Promise<string> {
	return (await world.level(levelId))?.songHash || '';
}

function knownSongs(hash: string) {
	return queryRows(world.surreal, surql`SELECT id FROM song WHERE record::id(id) = ${hash}`);
}

describe('fingerprints', () => {
	it('recognise a recording in another file, and tell songs apart', async () => {
		const [song, copy, other] = await Promise.all([
			listenTo(makeSong('Comet')),
			listenTo(alteredCopy(makeSong('Comet'))),
			listenTo(makeSong('Harbour'))
		]);

		expect(isSameRecording(song.fingerprint, copy.fingerprint)).toBe(true);
		expect(isSameRecording(song.fingerprint, other.fingerprint)).toBe(false);
	});

	it('find the levels with a recording', async () => {
		const levelId = await world.publish(maker, { songName: 'Comet' });
		await world.publish(maker, { songName: 'Harbour' });
		const copy = await listenTo(alteredCopy(makeSong('Comet')));

		const hashes = await new SongLibrary(world.surreal).findSame(copy.fingerprint);
		const [found] = await describeSongs(world.surreal, hashes);

		expect(hashes).toHaveLength(1);
		expect(found).toMatchObject({ name: 'Comet', hasNotice: false, blockedAt: undefined });
		expect(found.levels).toMatchObject([{ id: levelId, ownerName: 'maker', down: false }]);
	});
});

describe('blocked songs', () => {
	it('are refused in every file until they are unblocked', async () => {
		const songName = 'Lantern';
		const levelId = await world.publish(maker, { songName });
		const song = alteredCopy(makeSong(songName));
		const copyId = await world.publish(maker, { songName: 'Copy', song });

		const decision = { admin, targetId: levelId, note: 'The label asked' };
		const affected = await blockSongOfLevel(world.surreal, decision);

		expect(affected.map(({ id }) => id).sort()).toEqual([levelId, copyId].sort());
		await expect(world.publish(maker, { songName })).rejects.toMatchObject({ status: 451 });
		await expect(world.publish(maker, { songName, song })).rejects.toMatchObject({ status: 451 });
		const struck = await listStruckSongs(world.surreal);
		expect(struck).toMatchObject([{ name: songName, blockReason: 'The label asked' }]);

		await unblockSong(world.surreal, { admin, targetId: await songHash(levelId), note: '' });
		expect(await listStruckSongs(world.surreal)).toEqual([]);
		await expect(world.publish(maker, { songName })).resolves.toBeTruthy();
	});

	it('stay known when their level goes, other songs are forgotten', async () => {
		const blockedId = await world.publish(maker, { songName: 'Blocked' });
		const plainId = await world.publish(maker, { songName: 'Plain' });
		const [blockedHash, plainHash] = [await songHash(blockedId), await songHash(plainId)];
		await blockSongOfLevel(world.surreal, { admin, targetId: blockedId, note: '' });

		await world.levels.delete(maker, blockedId);
		await world.levels.delete(maker, plainId);

		expect(await knownSongs(plainHash)).toEqual([]);
		await expect(world.publish(maker, { songName: 'Blocked' })).rejects.toMatchObject({
			status: 451
		});
		await unblockSong(world.surreal, { admin, targetId: blockedHash, note: '' });
		await world.levels.forgetSongIfUnused(blockedHash);
		expect(await knownSongs(blockedHash)).toEqual([]);
	});

	it('are listed for a copyright notice too', async () => {
		const levelId = await world.publish(maker, { songName: 'Noticed' });
		await world.report(levelId, claimant('label@example.org'));

		const struck = await listStruckSongs(world.surreal);
		expect(struck).toMatchObject([{ name: 'Noticed', hasNotice: true, blockedAt: undefined }]);
	});
});
