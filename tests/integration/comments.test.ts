import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { surql, type Surreal } from 'surrealdb';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readActivity } from '#lib/server/admin/activity.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryRows } from '#lib/server/db/client.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { readHotkeys, removeEditorSettings, saveHotkeys } from '#lib/server/editorSettings.ts';
import { CommentService } from '#lib/server/levels/comments.ts';
import { findLevel, userRecord, type LevelRow } from '#lib/server/levels/levelRecords.ts';
import { LevelService } from '#lib/server/levels/levelService.ts';
import { createFileStorage } from '#lib/server/storage/blobStorage.ts';
import { Staydown } from '#lib/server/takedowns/staydown.ts';
import { createLevelUpload, ownSong } from '../support/levelFixture';
import { createTestDatabase } from '../support/testDatabase';

let surreal: Surreal;
let remove: () => Promise<void>;
let directory: string;
let levels: LevelService;
let comments: CommentService;
let mapper: SessionUser;
let player: SessionUser;
let admin: SessionUser;

async function createUser(id: string, role = 'user'): Promise<SessionUser> {
	const user = { name: `Name of ${id}`, email: `${id}@example.org`, role, emailVerified: true };
	const stored = { ...user, createdAt: new Date(), updatedAt: new Date() };
	await surreal.query(surql`CREATE ${userRecord(id)} CONTENT ${stored}`);
	return { ...user, id, suspended: false };
}

async function publishLevel(): Promise<LevelRow> {
	const details = { title: 'Neon', description: '', tags: [], ...ownSong };
	const id = await levels.publish(
		mapper,
		{ ...details, visibility: 'public' },
		createLevelUpload()
	);
	const level = await findLevel(surreal, id);
	if (!level) throw new Error('The level is gone');
	return level;
}

beforeAll(async () => {
	({ surreal, remove } = await createTestDatabase());
	await runMigrations(surreal);
	directory = await mkdtemp(join(tmpdir(), 'autochart-comments-'));
	const staydown = new Staydown(surreal, () => new Date());
	levels = new LevelService(surreal, createFileStorage(directory), staydown);
	comments = new CommentService(surreal);
	mapper = await createUser('mapper');
	player = await createUser('player');
	admin = await createUser('admin', 'admin');
});

afterAll(async () => {
	await remove();
	await rm(directory, { recursive: true, force: true });
});

describe('comments', () => {
	let level: LevelRow;

	beforeEach(async () => {
		level = await publishLevel();
	});

	it('lists the newest first, in pages, with the name of the author', async () => {
		for (let count = 1; count <= 21; count += 1) {
			await comments.add(player, level.id, `Comment ${count}`);
		}

		const first = await comments.list(level.id);
		expect(first.hasMore).toBe(true);
		expect(first.comments).toHaveLength(20);
		expect(first.comments[0]).toMatchObject({
			text: 'Comment 21',
			authorId: 'player',
			authorName: 'Name of player'
		});
		const second = await comments.list(level.id, 20);
		expect(second.hasMore).toBe(false);
		expect(second.comments.map((comment) => comment.text)).toEqual(['Comment 1']);
	});

	it('lets only the author and admins delete one, and logs what an admin removed', async () => {
		const own = await comments.add(player, level.id, 'Mine');
		const rude = await comments.add(player, level.id, 'Rude');

		await expect(comments.remove(mapper, level, own.id)).rejects.toMatchObject({ status: 403 });
		await comments.remove(player, level, own.id);
		await comments.remove(admin, level, rude.id);

		expect((await comments.list(level.id)).comments).toEqual([]);
		const [newest] = await readActivity(surreal, 1);
		expect(newest).toMatchObject({ action: 'remove comment', note: 'Rude' });
		await expect(comments.remove(admin, level, rude.id)).rejects.toMatchObject({ status: 404 });
	});

	it('does not reach a comment through another level', async () => {
		const comment = await comments.add(player, level.id, 'Here');
		const other = await publishLevel();

		await expect(comments.remove(player, other, comment.id)).rejects.toMatchObject({ status: 404 });
	});

	it('hides those of suspended accounts', async () => {
		await comments.add(player, level.id, 'Hello');

		await surreal.query(surql`UPDATE ${userRecord(player.id)} SET suspended = true`);
		expect((await comments.list(level.id)).comments).toEqual([]);
		await surreal.query(surql`UPDATE ${userRecord(player.id)} SET suspended = false`);
		expect((await comments.list(level.id)).comments).toHaveLength(1);
	});

	it('goes with its author and with its level', async () => {
		await comments.add(player, level.id, 'By the player');
		await comments.add(admin, level.id, 'By the admin');

		await comments.removeCommentsOf(player.id);
		expect((await comments.list(level.id)).comments).toHaveLength(1);
		await levels.delete(mapper, level.id);
		const left = surql`SELECT * FROM levelComment WHERE author = ${userRecord(admin.id)}`;
		expect(await queryRows(surreal, left)).toEqual([]);
	});
});

describe('hotkeys of an account', () => {
	it('are kept per account and replaced as a whole', async () => {
		expect(await readHotkeys(surreal, player.id)).toEqual({});

		await saveHotkeys(surreal, player.id, { play: ['KeyP'], undo: ['Ctrl+KeyU'] });
		await saveHotkeys(surreal, player.id, { play: ['KeyO'] });

		expect(await readHotkeys(surreal, player.id)).toEqual({ play: ['KeyO'] });
		expect(await readHotkeys(surreal, mapper.id)).toEqual({});
		await removeEditorSettings(surreal, player.id);
		expect(await readHotkeys(surreal, player.id)).toEqual({});
	});
});
