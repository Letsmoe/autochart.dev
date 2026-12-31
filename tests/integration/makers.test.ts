import { surql } from 'surrealdb';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { Follows } from '#lib/server/following/follows.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { readMaker, readMakers } from '#lib/server/profiles/makers.ts';
import { changeProfile } from '#lib/server/profiles/profileRecords.ts';
import { createLevelUpload, ownSong } from '../support/levelFixture';
import { createTakedownWorld, type TakedownWorld } from '../support/takedownWorld';

let world: TakedownWorld;
let maker: SessionUser;
let fan: SessionUser;

beforeEach(async () => {
	world = await createTakedownWorld();
	maker = await world.createUser('maker');
	fan = await world.createUser('fan');
});

afterEach(async () => {
	await world.close();
});

it('tells who made something, and whether the visitor follows them', async () => {
	await changeProfile(world.surreal, maker.id, { bio: 'I build stages.', color: '#c81414' });
	const details = { title: 'Shown', description: '', tags: [], ...ownSong };
	await world.levels.publish(maker, { ...details, visibility: 'public' }, createLevelUpload());
	await world.levels.publish(maker, { ...details, visibility: 'unlisted' }, createLevelUpload());
	await new Follows(world.surreal).follow(fan.id, maker.id);

	const makers = await readMakers(world.surreal, [maker.id, fan.id, maker.id], fan);
	expect(Object.keys(makers).sort()).toEqual([fan.id, maker.id]);
	expect(makers[maker.id]).toEqual({
		id: maker.id,
		name: maker.name,
		badge: { pictureAddress: '', color: '#c81414' },
		bio: 'I build stages.',
		levelCount: 1,
		followerCount: 1,
		isFollowed: true
	});
	expect(makers[fan.id]).toMatchObject({ bio: '', followerCount: 0, isFollowed: false });
	expect(await readMaker(world.surreal, maker, undefined)).toMatchObject({ isFollowed: false });
});

it('shows only the name of a suspended account', async () => {
	await changeProfile(world.surreal, maker.id, { bio: 'Gone', color: '#c81414' });
	await world.surreal.query(surql`UPDATE ${userRecord(maker.id)} SET suspended = true`);
	expect(await readMakers(world.surreal, [maker.id], fan)).toEqual({});
	expect(await readMaker(world.surreal, maker, fan)).toMatchObject({
		name: maker.name,
		bio: '',
		badge: { pictureAddress: '', color: '' }
	});
});
