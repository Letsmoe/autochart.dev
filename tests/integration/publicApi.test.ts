import { createHash } from 'node:crypto';
import { surql } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { levelRecord } from '#lib/server/levels/levelRecords.ts';
import { findPublicLevel, listPublicLevels } from '#lib/server/levels/publicApi.ts';
import { createLevelUpload } from '../support/levelFixture';
import { createTakedownWorld, type TakedownWorld } from '../support/takedownWorld';

const origin = 'https://levels.example.org';
let world: TakedownWorld;
let owner: SessionUser;
let publicId: string;
let unlistedId: string;

function list(query: string) {
	return listPublicLevels(world.surreal, new URLSearchParams(query), origin);
}

beforeAll(async () => {
	world = await createTakedownWorld();
	owner = await world.createUser('maker');
	publicId = await world.publish(owner, { songName: 'Night Drive' });
	const details = { title: 'Hidden Gem', description: '', tags: [], visibility: 'unlisted' };
	unlistedId = await world.levels.publish(
		owner,
		{
			...details,
			visibility: 'unlisted',
			songLicence: 'ccBy4',
			songSource: 'https://songs.example.org/gem'
		},
		createLevelUpload({ songName: 'Hidden Gem' })
	);
});

afterAll(async () => {
	await world.close();
});

describe('the API for the mod', () => {
	it('keeps the shape of a level', async () => {
		const level = await findPublicLevel(world.surreal, publicId, origin);
		const hash: unknown = expect.stringMatching(/^[0-9a-f]{64}$/);

		expect(Object.keys(level || {}).sort()).toEqual(
			[
				'id',
				'version',
				'title',
				'songName',
				'songAuthorName',
				'songLicence',
				'songLicenceUrl',
				'songSourceUrl',
				'mapper',
				'aiGenerated',
				'durationSeconds',
				'difficulties',
				'upvotes',
				'downvotes',
				'downloads',
				'publishedAt',
				'archiveUrl',
				'archiveBytes',
				'archiveSha256',
				'coverUrl'
			].sort()
		);
		expect(level).toMatchObject({
			id: publicId,
			version: 1,
			mapper: 'Fixture Mapper',
			archiveSha256: hash,
			archiveUrl: `${origin}/api/files/${level?.archiveSha256}.zip`
		});
		expect(Object.keys(level?.difficulties[0] || {}).sort()).toEqual([
			'characteristic',
			'name',
			'notes',
			'notesPerSecond'
		]);
		expect(new Date(level?.publishedAt || '').toISOString()).toBe(level?.publishedAt);
		expect(level?.coverUrl).toMatch(
			/^https:\/\/levels\.example\.org\/api\/files\/[0-9a-f]{64}\.jpg$/
		);
	});

	it('names the licence of a song with what its credits need', async () => {
		expect(await findPublicLevel(world.surreal, unlistedId, origin)).toMatchObject({
			songLicence: 'CC BY 4.0',
			songLicenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
			songSourceUrl: 'https://songs.example.org/gem'
		});
		expect(await findPublicLevel(world.surreal, publicId, origin)).toMatchObject({
			songLicence: '',
			songLicenceUrl: ''
		});
	});

	it('names the archive by the hash of its content', async () => {
		const level = await findPublicLevel(world.surreal, publicId, origin);
		const content = await world.storage.get(level?.archiveSha256 || '');

		expect(content?.length).toBe(level?.archiveBytes);
		expect(
			createHash('sha256')
				.update(new Uint8Array(content || []))
				.digest('hex')
		).toBe(level?.archiveSha256);
	});

	it('lists public levels only, but gives an unlisted one by its id', async () => {
		const page = await list('');

		expect(Object.keys(page).sort()).toEqual(['hasMore', 'levels']);
		expect(page.hasMore).toBe(false);
		expect(page.levels.map((level) => level.id)).toEqual([publicId]);
		expect(await findPublicLevel(world.surreal, unlistedId, origin)).toBeDefined();
		expect(await findPublicLevel(world.surreal, 'unknownlevel', origin)).toBeUndefined();
	});

	it('filters, sorts and pages', async () => {
		expect((await list('query=night&difficulty=Expert&sort=rating')).levels).toHaveLength(1);
		expect((await list('query=absent&sort=downloads')).levels).toEqual([]);
		expect((await list('difficulty=Easy')).levels).toEqual([]);
		expect((await list('page=1')).levels).toEqual([]);
	});

	it('can leave out levels with the label for generated ones', async () => {
		await world.surreal.query(surql`UPDATE ${levelRecord(publicId)} SET aiGenerated = true`);

		expect((await list('handmade=1')).levels).toEqual([]);
		expect((await list('')).levels).toHaveLength(1);

		await world.surreal.query(surql`UPDATE ${levelRecord(publicId)} SET aiGenerated = false`);
		expect((await list('handmade=1')).levels).toHaveLength(1);
	});

	it('forgets a level that is taken down', async () => {
		await world.report(publicId);

		expect((await list('')).levels).toEqual([]);
		expect(await findPublicLevel(world.surreal, publicId, origin)).toBeUndefined();
	});
});
