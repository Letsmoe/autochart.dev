import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BoundQuery, surql, type Surreal } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { countOpenWork } from '#lib/server/admin/overview.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryRows } from '#lib/server/db/client.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { migrations } from '#lib/server/db/migrations/index.ts';
import { CommentService } from '#lib/server/levels/comments.ts';
import { levelRecord, userRecord } from '#lib/server/levels/levelRecords.ts';
import { LevelService } from '#lib/server/levels/levelService.ts';
import { RatingService } from '#lib/server/levels/ratings.ts';
import { listOpenReports, listSettledReports } from '#lib/server/moderation/reportQueue.ts';
import { FeaturedPlayers } from '#lib/server/profiles/featuredPlayers.ts';
import { shownProfile } from '#lib/server/profiles/profilePage.ts';
import {
	changeProfile,
	findProfile,
	isPublishedPicture,
	readBadge
} from '#lib/server/profiles/profileRecords.ts';
import { createProfileReport } from '#lib/server/profiles/profileReports.ts';
import { ProfileService } from '#lib/server/profiles/profileService.ts';
import { createFileStorage, type BlobStorage } from '#lib/server/storage/blobStorage.ts';
import { Staydown } from '#lib/server/takedowns/staydown.ts';
import type { ProfileChoices } from '#lib/shared/profiles.ts';
import { createLevelUpload, ownSong, tinyPng } from '../support/levelFixture';
import { createTestDatabase } from '../support/testDatabase';

let surreal: Surreal;
let remove: () => Promise<void>;
let directory: string;
let storage: BlobStorage;
let levels: LevelService;
let ratings: RatingService;
let profiles: ProfileService;

const nothing: ProfileChoices = {
	bio: '',
	color: '',
	stage: '',
	favouriteLevelId: '',
	saber: undefined
};

async function createUser(id: string): Promise<SessionUser> {
	const user = { name: `Name of ${id}`, email: `${id}@example.org`, role: 'user' };
	const stored = { ...user, emailVerified: true, createdAt: new Date(), updatedAt: new Date() };
	await surreal.query(surql`CREATE ${userRecord(id)} CONTENT ${stored}`);
	return { ...user, id, emailVerified: true, suspended: false };
}

function publish(owner: SessionUser, songName: string): Promise<string> {
	const details = { title: songName, description: '', tags: [], ...ownSong };
	const upload = createLevelUpload({ songName });
	return levels.publish(owner, { ...details, visibility: 'public' }, upload);
}

async function suspend(userId: string, suspended: boolean) {
	await surreal.query(surql`UPDATE ${userRecord(userId)} SET suspended = ${suspended}`);
}

async function queuedPurges(): Promise<string[]> {
	const jobs = await queryRows<string[]>(
		surreal,
		surql`SELECT VALUE payload.files FROM outbox WHERE kind = 'purge'`
	);
	return jobs.flat();
}

function hashOf(address: string): string {
	return address.replace('/api/files/', '').replace('.webp', '');
}

/** A JPEG that says where it was taken, with something else after its end. */
function photoWithSecrets(): Uint8Array {
	const source = join(directory, 'photo.jpg');
	execFileSync('ffmpeg', [
		...['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=900x600'],
		...['-frames:v', '1', '-metadata', 'comment=home-address', source]
	]);
	return new Uint8Array(Buffer.concat([readFileSync(source), Buffer.from('<script>evil')]));
}

/** Equal pictures share a file, so tests that remove one take their own colour. */
function pictureOfColor(color: string): Uint8Array {
	const source = join(directory, `${color}.png`);
	execFileSync('ffmpeg', [
		...['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `color=c=${color}:size=64x64`],
		...['-frames:v', '1', source]
	]);
	return new Uint8Array(readFileSync(source));
}

beforeAll(async () => {
	({ surreal, remove } = await createTestDatabase());
	directory = await mkdtemp(join(tmpdir(), 'autochart-profiles-'));
	storage = createFileStorage(directory);
});

afterAll(async () => {
	await remove();
	await rm(directory, { recursive: true, force: true });
});

describe('the migration', () => {
	it('runs on a database with data, whose accounts need no profile', async () => {
		const first = migrations.findIndex((migration) => migration.name === '0013_profiles');
		if (first < 0) throw new Error('The profiles migration is not registered');
		const added = migrations.splice(first);
		await runMigrations(surreal);
		migrations.push(...added);
		const old = await createUser('old');
		const fan = await createUser('oldfan');
		await surreal.query(
			new BoundQuery(`CREATE levelRating SET level = level:oldlevel123, user = user:oldfan,
				rating = 1, updatedAt = time::now()`)
		);

		expect(await runMigrations(surreal)).toEqual(added.map((migration) => migration.name));

		expect(await shownProfile(surreal, old.id)).toMatchObject({
			badge: { pictureAddress: '', color: '' },
			bio: '',
			stage: '',
			featuredOptOut: false
		});
		await surreal.query(surql`DELETE levelRating WHERE user = ${userRecord(fan.id)}`);
		levels = new LevelService(surreal, storage, new Staydown(surreal, () => new Date()));
		ratings = new RatingService(surreal);
		profiles = new ProfileService(surreal, storage);
	});
});

describe('a picture', () => {
	it('is written anew as a small square without what else the file held', async () => {
		const user = await createUser('photographer');
		const address = await profiles.setPicture(user.id, photoWithSecrets());

		expect(address).toMatch(/^\/api\/files\/[0-9a-f]{64}\.webp$/);
		const stored = Buffer.from((await storage.get(hashOf(address))) || []);
		expect(stored.subarray(8, 12).toString()).toBe('WEBP');
		expect(stored.length).toBeLessThan(40_000);
		expect(stored.includes('home-address')).toBe(false);
		expect(stored.includes('evil')).toBe(false);
		expect(stored.includes('EXIF')).toBe(false);
		const file = join(directory, 'stored.webp');
		writeFileSync(file, stored);
		const size = ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file];
		expect(execFileSync('ffprobe', size).toString().trim()).toBe('256,256');
	});

	it('refuses other files, broken ones and too large ones', async () => {
		const user = await createUser('sneaky');
		const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>');
		const broken = Buffer.from('\x89PNG\r\n\x1a\nnothing', 'latin1');

		for (const upload of [svg, broken, Buffer.from('GIF89a')]) {
			await expect(profiles.setPicture(user.id, upload)).rejects.toMatchObject({ status: 400 });
		}
		const large = new Uint8Array(2_000_001);
		await expect(profiles.setPicture(user.id, large)).rejects.toMatchObject({ status: 413 });
		expect((await findProfile(surreal, user.id)).pictureHash).toBeUndefined();
	});

	it('goes when replaced or removed, unless another profile shows it, and is purged', async () => {
		const first = await createUser('first');
		const second = await createUser('second');
		const shared = hashOf(await profiles.setPicture(first.id, tinyPng()));
		await profiles.setPicture(second.id, tinyPng());

		await profiles.setPicture(first.id, photoWithSecrets());
		expect(await storage.get(shared)).toBeDefined();
		expect(await profiles.removePicture(second.id)).toBe(true);
		expect(await storage.get(shared)).toBeUndefined();
		expect(await isPublishedPicture(surreal, shared)).toBe(false);
		expect(await queuedPurges()).toContain(`${shared}.webp`);
		expect(await profiles.removePicture(second.id)).toBe(false);
	});

	it('is not handed out while its account is suspended', async () => {
		const user = await createUser('banned');
		const hash = hashOf(await profiles.setPicture(user.id, tinyPng()));
		expect(await isPublishedPicture(surreal, hash)).toBe(true);

		await suspend(user.id, true);

		expect(await isPublishedPicture(surreal, hash)).toBe(false);
		expect(await readBadge(surreal, user.id)).toEqual({ pictureAddress: '', color: '' });
		expect(await queuedPurges()).toContain(`${hash}.webp`);
	});
});

describe('a profile', () => {
	it('keeps what was chosen and shows it next to comments', async () => {
		const player = await createUser('chooser');
		const mapper = await createUser('mapper');
		const favouriteLevelId = await publish(mapper, 'Favourite');

		await profiles.save(player.id, {
			bio: 'Hello\nthere',
			color: '#ff0000',
			stage: 'NiceEnvironment',
			favouriteLevelId,
			saber: { source: 'own', id: 'katana' }
		});

		const shown = await shownProfile(surreal, player.id);
		expect(shown).toMatchObject({ bio: 'Hello\nthere', stage: 'NiceEnvironment' });
		expect(shown.favourite).toMatchObject({ id: favouriteLevelId, title: 'Favourite' });
		expect(shown.saber).toMatchObject({ source: 'own', id: 'katana' });
		const comments = new CommentService(surreal);
		const comment = await comments.add(player, favouriteLevelId, 'Mine');
		expect(comment.authorBadge.color).toBe('#ff0000');

		await profiles.save(player.id, nothing);
		const emptied = await shownProfile(surreal, player.id);
		expect(emptied.favourite).toBeUndefined();
		expect(emptied.saber).toBeUndefined();
	});

	it('drops a favourite level that is not public any more', async () => {
		const player = await createUser('loyal');
		const mapper = await createUser('shy');
		const favouriteLevelId = await publish(mapper, 'Vanishing');
		await profiles.save(player.id, { ...nothing, favouriteLevelId });

		const record = levelRecord(favouriteLevelId);
		await surreal.query(surql`UPDATE ${record} SET visibility = 'unlisted'`);

		expect((await shownProfile(surreal, player.id)).favourite).toBeUndefined();
		const again = profiles.save(player.id, { ...nothing, favouriteLevelId });
		await expect(again).rejects.toMatchObject({ status: 400 });
	});

	it('takes no saber that others cannot see', async () => {
		const player = await createUser('fencer');
		const saber = { source: 'published' as const, id: 'doesnotexist' };

		const attempt = profiles.save(player.id, { ...nothing, saber });

		await expect(attempt).rejects.toMatchObject({ status: 400 });
	});

	it('goes with its account, and its reports are settled', async () => {
		const user = await createUser('leaving');
		const reporter = await createUser('reporting');
		const hash = hashOf(await profiles.setPicture(user.id, pictureOfColor('green')));
		const report = { reason: 'offensive' as const, details: 'Look', contactAddress: undefined };
		await createProfileReport(surreal, user, report, reporter.id);
		expect((await countOpenWork(surreal)).reports).toBe(1);
		expect(await listOpenReports(surreal)).toMatchObject([
			{ kind: 'profile', subjectId: 'leaving', subjectState: 'visible' }
		]);

		await profiles.removeAllOf(user.id);
		await surreal.query(surql`DELETE ${userRecord(user.id)}`);

		expect(await storage.get(hash)).toBeUndefined();
		const rows = surql`SELECT * FROM profile WHERE owner = ${userRecord(user.id)}`;
		expect(await queryRows(surreal, rows)).toEqual([]);
		const { reports } = await listSettledReports(surreal, 0);
		expect(reports).toMatchObject([{ kind: 'profile', outcome: 'deleted' }]);
		expect(reports[0].subjectState).toBeUndefined();
	});
});

describe('featured players', () => {
	let fans: SessionUser[];
	let mapper: SessionUser;
	let levelIds: string[];
	let now = new Date();

	const featured = () => new FeaturedPlayers(surreal, () => now);
	const idsOf = async (players: FeaturedPlayers) => (await players.list()).map(({ id }) => id);

	async function rate(fan: SessionUser, levelId: string, rating: 1 | -1) {
		const record = levelRecord(levelId);
		const rows = await queryRows<{ id: string; ownerId: string }>(
			surreal,
			surql`SELECT record::id(id) AS id, record::id(owner) AS ownerId FROM ${record}`
		);
		await ratings.rate(fan, rows[0] as never, rating);
	}

	beforeAll(async () => {
		await surreal.query(surql`DELETE levelRating`);
		mapper = await createUser('star');
		fans = [];
		for (const name of ['fanone', 'fantwo', 'fanthree']) fans.push(await createUser(name));
		levelIds = [await publish(mapper, 'One'), await publish(mapper, 'Two')];
	});

	it('takes nobody with fewer than three raters, whatever they rate', async () => {
		for (const levelId of levelIds) {
			await rate(fans[0], levelId, 1);
			await rate(fans[1], levelId, 1);
		}

		expect(await idsOf(featured())).toEqual([]);
	});

	it('takes those rated well this week, and keeps the ranking for some minutes', async () => {
		const cached = featured();
		expect(await idsOf(cached)).toEqual([]);
		await rate(fans[2], levelIds[0], 1);

		expect(await idsOf(cached)).toEqual([]);
		now = new Date(now.getTime() + 6 * 60_000);
		expect(await cached.list()).toMatchObject([{ id: 'star', name: 'Name of star' }]);

		now = new Date(now.getTime() + 8 * 86_400_000);
		expect(await idsOf(cached)).toEqual([]);
		now = new Date();
	});

	it('leaves out at once who opted out, was hidden or is suspended', async () => {
		const cached = featured();
		expect(await idsOf(cached)).toEqual(['star']);

		await profiles.setFeaturedOptOut(mapper.id, true);
		expect(await idsOf(cached)).toEqual([]);
		await profiles.setFeaturedOptOut(mapper.id, false);
		await changeProfile(surreal, mapper.id, { featuredHidden: true });
		expect(await idsOf(cached)).toEqual([]);
		await changeProfile(surreal, mapper.id, { featuredHidden: false });
		await suspend(mapper.id, true);
		expect(await idsOf(cached)).toEqual([]);
		expect(await idsOf(featured())).toEqual([]);
		await suspend(mapper.id, false);
		expect(await idsOf(cached)).toEqual(['star']);
	});

	it('counts only public levels', async () => {
		for (const levelId of levelIds) {
			const record = levelRecord(levelId);
			await surreal.query(surql`UPDATE ${record} SET moderation = 'hidden'`);
		}

		expect(await idsOf(featured())).toEqual([]);
	});
});
