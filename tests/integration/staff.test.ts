/** Staff roles: what each right opens, what moderators cannot decide, and how roles change. */
import { surql } from 'surrealdb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActivityLog } from '#lib/server/activity/activityLog.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { Rankings } from '#lib/server/rankings/rankings.ts';
import { queryRows } from '#lib/server/db/client.ts';
import { canView } from '#lib/server/levels/access.ts';
import { Follows } from '#lib/server/following/follows.ts';
import { CommentService } from '#lib/server/levels/comments.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { listOpenReports } from '#lib/server/moderation/reportQueue.ts';
import { createReport } from '#lib/server/moderation/reports.ts';
import { ProfileService } from '#lib/server/profiles/profileService.ts';
import { createProfileReport } from '#lib/server/profiles/profileReports.ts';
import { readTakedownRules } from '#lib/server/takedowns/rules.ts';
import { defaultTexts } from '#lib/server/takedowns/texts.ts';
import { permissionsOf, setRole } from '#lib/server/admin/team.ts';
import { readGlb } from '#lib/sabers/glb/readGlb.ts';
import { allPermissions, completePermissions, type Permission } from '#lib/shared/permissions.ts';
import { saberLicence } from '#lib/shared/saberLicence.ts';
import { createGlb } from '../support/saberFixture';
import {
	claimant,
	createTakedownWorld,
	operatorEmail,
	type TakedownWorld
} from '../support/takedownWorld';

const running = vi.hoisted((): { services: object } => ({ services: {} }));
vi.mock('#lib/server/app.ts', () => ({ services: () => running.services }));

const overviewPage = await import('../../src/routes/(site)/admin/+page.server.ts');
const layout = await import('../../src/routes/(site)/admin/+layout.server.ts');
const reportsPage = await import('../../src/routes/(site)/admin/reports/+page.server.ts');
const takedownsPage = await import('../../src/routes/(site)/admin/takedowns/+page.server.ts');
const songsPage = await import('../../src/routes/(site)/admin/songs/+page.server.ts');
const accountsPage = await import('../../src/routes/(site)/admin/accounts/+page.server.ts');
const accountPage = await import('../../src/routes/(site)/admin/accounts/[id]/+page.server.ts');
const levelsPage = await import('../../src/routes/(site)/admin/levels/+page.server.ts');
const logPage = await import('../../src/routes/(site)/admin/log/+page.server.ts');
const verificationPage = await import('../../src/routes/(site)/admin/verification/+page.server.ts');
const statisticsPage = await import('../../src/routes/(site)/admin/statistics/+page.server.ts');
const teamPage = await import('../../src/routes/(site)/admin/team/+page.server.ts');
const { loadLevelPage, moderateLevel } = await import('#lib/server/levels/levelPage.ts');
const { loadSaberPage, moderateSaber } = await import('#lib/server/sabers/saberPage.ts');

/** The pages' loads and actions, as far as these tests call them. */
type Handler = (event: never) => unknown;

let world: TakedownWorld;
let admin: SessionUser;
let player: SessionUser;

beforeEach(async () => {
	world = await createTakedownWorld();
	running.services = {
		surreal: world.surreal,
		takedowns: world.takedowns,
		levels: world.levels,
		sabers: world.sabers,
		profiles: new ProfileService(world.surreal, world.storage),
		comments: new CommentService(world.surreal),
		follows: new Follows(world.surreal),
		ratings: { ratingOf: () => Promise.resolve(0) },
		rankings: new Rankings(world.surreal, world.storage, () => new Date()),
		activity: new ActivityLog(world.surreal, () => new Date()),
		mailer: { send: () => {} },
		settings: {
			takedownTexts: defaultTexts,
			takedownRules: readTakedownRules({}),
			operator: { email: operatorEmail }
		}
	};
	admin = await world.createUser('admin', 'admin');
	player = await world.createUser('player');
});

afterEach(async () => {
	await world.close();
});

async function moderator(...rights: Permission[]): Promise<SessionUser> {
	const user = await world.createUser('moderator', 'moderator');
	const permissions = completePermissions(rights);
	await world.surreal.query(surql`UPDATE ${userRecord(user.id)} SET permissions = ${permissions}`);
	return { ...user, permissions };
}

function load(handler: Handler, user: SessionUser | undefined, path = '/admin', params = {}) {
	const url = new URL(path, 'https://levels.example.org');
	return Promise.resolve(handler({ locals: { user }, url, params } as never));
}

function act(
	handler: Handler,
	user: SessionUser,
	fields: Record<string, string | string[]>,
	params = {}
) {
	const form = new FormData();
	for (const [name, value] of Object.entries(fields)) {
		for (const entry of [value].flat()) form.append(name, entry);
	}
	const request = new Request('https://levels.example.org/admin', { method: 'POST', body: form });
	return Promise.resolve(handler({ locals: { user }, request, params } as never));
}

const pages: { name: string; handler: Handler; right: Permission }[] = [
	{ name: 'reports', handler: reportsPage.load as Handler, right: 'reports' },
	{ name: 'takedowns', handler: takedownsPage.load as Handler, right: 'takedowns' },
	{ name: 'songs', handler: songsPage.load as Handler, right: 'songs' },
	{ name: 'accounts', handler: accountsPage.load as Handler, right: 'accounts' },
	{ name: 'account', handler: accountPage.load as Handler, right: 'accounts' },
	{ name: 'levels', handler: levelsPage.load as Handler, right: 'levels' },
	{ name: 'log', handler: logPage.load as Handler, right: 'log' },
	{ name: 'verification', handler: verificationPage.load as Handler, right: 'scores' },
	{ name: 'statistics', handler: statisticsPage.load as Handler, right: 'statistics' }
];

const actions: { name: string; handler: unknown; right: Permission }[] = [
	{ name: 'reports moderate', handler: reportsPage.actions.moderate, right: 'reports' },
	{ name: 'reports dismiss', handler: reportsPage.actions.dismiss, right: 'reports' },
	{ name: 'reports reopen', handler: reportsPage.actions.reopen, right: 'reports' },
	{ name: 'reports picture', handler: reportsPage.actions.removePicture, right: 'reports' },
	{ name: 'reports bio', handler: reportsPage.actions.removeBio, right: 'reports' },
	{ name: 'takedown', handler: takedownsPage.actions.takeDown, right: 'takedowns' },
	{ name: 'reject', handler: takedownsPage.actions.reject, right: 'takedowns' },
	{ name: 'answer', handler: takedownsPage.actions.answer, right: 'takedowns' },
	{ name: 'block', handler: songsPage.actions.block, right: 'songs' },
	{ name: 'unblock', handler: songsPage.actions.unblock, right: 'songs' },
	{ name: 'look up', handler: songsPage.actions.lookUp, right: 'songs' },
	{ name: 'strike', handler: accountPage.actions.strike, right: 'strikes' },
	{ name: 'revoke', handler: accountPage.actions.revoke, right: 'strikes' },
	{ name: 'suspend', handler: accountPage.actions.suspend, right: 'suspensions' },
	{ name: 'lift', handler: accountPage.actions.lift, right: 'suspensions' },
	{ name: 'remove picture', handler: accountPage.actions.removePicture, right: 'profiles' },
	{ name: 'remove bio', handler: accountPage.actions.removeBio, right: 'profiles' },
	{ name: 'hide featured', handler: accountPage.actions.hideFeatured, right: 'profiles' },
	{ name: 'show featured', handler: accountPage.actions.showFeatured, right: 'profiles' },
	{ name: 'decide on a play', handler: verificationPage.actions.decide, right: 'scores' },
	{ name: 'undo a decision', handler: verificationPage.actions.undo, right: 'scores' },
	{ name: 'message a player', handler: verificationPage.actions.message, right: 'scores' },
	{ name: 'exclude', handler: verificationPage.actions.exclude, right: 'scores' },
	{ name: 'readmit', handler: verificationPage.actions.readmit, right: 'scores' }
];

const notFound = { status: 404 };

describe('a right', () => {
	it.each(allPermissions)('“%s” opens its own pages and forms only', async (permission) => {
		const user = await moderator(permission);

		for (const { name, handler, right } of pages) {
			const attempt = load(handler, user, '/admin', { id: player.id });
			if (user.permissions?.includes(right)) await expect(attempt, name).resolves.toBeDefined();
			else await expect(attempt, name).rejects.toMatchObject(notFound);
		}
		for (const { name, handler, right } of actions) {
			const attempt = act(handler as Handler, user, { targetId: 'missing', answer: 'No.' });
			// What is allowed fails for the target that does not exist, but answers
			if (user.permissions?.includes(right)) await expect(attempt, name).resolves.toBeDefined();
			else await expect(attempt, name).rejects.toMatchObject(notFound);
		}
		await expect(load(overviewPage.load as Handler, user)).resolves.toBeDefined();
		await expect(load(teamPage.load as Handler, user)).rejects.toMatchObject(notFound);
		await expect(
			act(accountPage.actions.role as Handler, user, { targetId: player.id, role: 'user' })
		).rejects.toMatchObject(notFound);
	});

	it('is needed even for the overview, and a suspension takes it', async () => {
		const suspended = { ...(await moderator(...allPermissions)), suspended: true };

		for (const user of [undefined, player, suspended]) {
			for (const handler of [overviewPage.load, layout.load, levelsPage.load]) {
				await expect(load(handler as Handler, user)).rejects.toMatchObject(notFound);
			}
		}
	});
});

describe('what a moderator is sent', () => {
	it('holds only the numbers and decisions of their areas', async () => {
		const reporter = await moderator('reports');

		const overview = await load(overviewPage.load as Handler, reporter);
		const frame = await load(layout.load as Handler, reporter);

		expect(overview).toEqual({ overview: { totals: {} }, activities: undefined });
		expect(frame).toEqual({ openWork: { reports: 0 } });
	});

	it('holds mail addresses only with the right to them', async () => {
		const levelId = await world.publish(player);
		const level = await world.level(levelId);
		await createReport(
			world.surreal,
			level as never,
			{ reason: 'other', details: 'Look', contactAddress: 'reporter@example.org' },
			undefined
		);
		const blind = await moderator('reports', 'accounts');
		const sighted = await moderator('reports', 'addresses');
		const search = `/admin/accounts?search=${encodeURIComponent(player.email)}`;

		const hidden = JSON.stringify([
			await load(reportsPage.load as Handler, blind),
			await load(accountsPage.load as Handler, blind, '/admin/accounts'),
			await load(accountPage.load as Handler, blind, '/admin', { id: player.id })
		]);
		expect(hidden).not.toContain('@example.org');
		await expect(load(accountsPage.load as Handler, blind, search)).resolves.toMatchObject({
			accounts: []
		});
		await expect(load(accountsPage.load as Handler, sighted, search)).resolves.toMatchObject({
			accounts: [{ email: player.email }]
		});
		const shown = JSON.stringify(await load(reportsPage.load as Handler, sighted));
		expect(shown).toContain('reporter@example.org');
	});

	it('leaves strikes, suspensions, the role and the activity out of an account without the rights', async () => {
		await world.takedowns.suspend({ admin, targetId: player.id, note: 'Spam reason' });
		const user = await moderator('accounts');
		const reader = await moderator('statistics');

		const page = await load(accountPage.load as Handler, user, '/admin', { id: player.id });
		const readPage = await load(accountPage.load as Handler, reader, '/admin', { id: player.id });

		expect(page).toMatchObject({ strikes: undefined, team: undefined, activity: undefined });
		expect(JSON.stringify(page)).not.toContain('Spam reason');
		expect(readPage).toMatchObject({ activity: { page: 0, hasObjected: false } });
	});

	it('holds what was written about copyright notices only with that right', async () => {
		await world.surreal.query(surql`CREATE takedownLog CONTENT {
			noticeId: 'abcdefgh', action: 'court action reported', actor: 'claimant',
			detail: '2 Example Road', createdAt: time::now() }`);

		const reader = await load(logPage.load as Handler, await moderator('log'));
		const decider = await load(logPage.load as Handler, await moderator('log', 'takedowns'));

		expect(JSON.stringify(reader)).not.toContain('Example Road');
		expect(JSON.stringify(decider)).toContain('Example Road');
	});
});

describe('hidden levels and comments', () => {
	it('open to the rights about them, but not on what is their own', async () => {
		const levels = await moderator('levels');
		const comments = await moderator('comments');
		const theirs = await world.publish(levels);
		const others = await world.publish(player, { songName: 'Other' });
		for (const id of [theirs, others]) {
			await world.surreal.query(
				surql`UPDATE type::record('level', ${id}) SET moderation = 'removed'`
			);
		}
		const level = async (id: string) => (await world.level(id)) as never;

		expect(canView(await level(others), levels)).toBe(true);
		expect(canView(await level(others), await moderator('reports'))).toBe(true);
		expect(canView(await level(others), comments)).toBe(false);
		expect(canView(await level(theirs), levels)).toBe(false);
	});

	it('let the right to comments delete the comments of others', async () => {
		const comments = new CommentService(world.surreal);
		const level = (await world.level(await world.publish(player))) as never as { id: string };
		const comment = await comments.add(player, level.id, 'Rude');

		const other = await moderator('levels');
		await expect(comments.remove(other, level as never, comment.id)).rejects.toMatchObject({
			status: 403
		});
		await comments.remove(await moderator('comments'), level as never, comment.id);
		expect((await comments.list(level.id)).comments).toEqual([]);
	});
});

describe('a moderator', () => {
	const refused = { status: 403 };

	function publishSaber(owner: SessionUser): Promise<string> {
		return world.sabers.publish(owner, {
			details: { title: 'Comet', description: '', visibility: 'public' },
			mesh: readGlb(createGlb()),
			licenceVersion: saberLicence.version
		});
	}

	it('cannot decide on their own level or the reports about it', async () => {
		const user = await moderator(...allPermissions);
		const levelId = await world.publish(user);
		await createReport(
			world.surreal,
			(await world.level(levelId)) as never,
			{ reason: 'other', details: '', contactAddress: undefined },
			undefined
		);
		const [report] = await listOpenReports(world.surreal);
		const target = { kind: 'level', targetId: levelId, state: 'hidden' };

		expect(report.subjectOwnerId).toBe(user.id);
		await expect(act(reportsPage.actions.moderate as Handler, user, target)).resolves.toMatchObject(
			refused
		);
		await expect(
			act(moderateLevel, user, { state: 'hidden' }, { id: levelId })
		).resolves.toMatchObject(refused);
		await expect(
			act(reportsPage.actions.dismiss as Handler, user, { kind: 'level', targetId: report.id })
		).resolves.toMatchObject(refused);
		await expect(load(loadLevelPage, user, '/levels', { id: levelId })).resolves.toMatchObject({
			mayModerate: false
		});
		expect(await listOpenReports(world.surreal)).toHaveLength(1);
		expect((await world.level(levelId))?.moderation).toBe('visible');
	});

	it('cannot block or unblock the song of their own level', async () => {
		const user = await moderator('songs', 'levels');
		const levelId = await world.publish(user);
		const address = `https://levels.example.org/levels/${levelId}`;
		const songHash = (await world.level(levelId))?.songHash as string;

		await expect(
			act(songsPage.actions.block as Handler, user, { targetId: address })
		).resolves.toMatchObject(refused);
		await expect(
			act(songsPage.actions.unblock as Handler, user, { targetId: songHash })
		).resolves.toMatchObject(refused);
	});

	it('needs the right to levels to remove them along with a blocked song', async () => {
		const user = await moderator('songs');
		const levelId = await world.publish(player);
		const address = `https://levels.example.org/levels/${levelId}`;

		await expect(
			act(songsPage.actions.block as Handler, user, { targetId: address, removeLevels: 'yes' })
		).resolves.toMatchObject(refused);
		const blocked = await queryRows(
			world.surreal,
			surql`SELECT * FROM song WHERE blockedAt != NONE`
		);
		expect(blocked).toEqual([]);
	});

	it('cannot decide on their own saber or profile', async () => {
		const user = await moderator(...allPermissions);
		const saberId = await publishSaber(user);
		const report = { reason: 'other' as const, details: '', contactAddress: undefined };
		await createProfileReport(world.surreal, user, report, undefined);
		const [open] = await listOpenReports(world.surreal);
		const params = { id: saberId };

		await expect(act(moderateSaber, user, { state: 'removed' }, params)).resolves.toMatchObject(
			refused
		);
		await expect(load(loadSaberPage, user, '/sabers', params)).resolves.toMatchObject({
			mayModerate: false
		});
		for (const name of ['removePicture', 'removeBio', 'hideFeatured', 'showFeatured'] as const) {
			const attempt = act(accountPage.actions[name] as Handler, user, { targetId: user.id });
			await expect(attempt, name).resolves.toMatchObject(refused);
		}
		await expect(
			act(reportsPage.actions.dismiss as Handler, user, { kind: 'profile', targetId: open.id })
		).resolves.toMatchObject(refused);
	});

	it('cannot decide on notices about their own uploads', async () => {
		const user = await moderator('takedowns');
		const levelId = await world.publish(user);
		const noticeId = await world.report(levelId, claimant());

		await expect(
			act(takedownsPage.actions.reject as Handler, user, { noticeId })
		).resolves.toMatchObject(refused);
		expect((await world.notice(noticeId)).status).toBe('active');
	});

	it('cannot strike or suspend staff or themselves', async () => {
		const user = await moderator('strikes', 'suspensions');
		const colleague = await moderator('reports');
		await world.takedowns.giveStrike({ admin, targetId: colleague.id, note: 'Careless' });
		const [strike] = await world.takedowns.strikesOf(colleague.id);

		for (const targetId of [user.id, colleague.id, admin.id]) {
			const fields = { targetId, note: 'Because', days: '7' };
			for (const name of ['strike', 'suspend', 'lift'] as const) {
				const attempt = act(accountPage.actions[name] as Handler, user, fields);
				await expect(attempt, name).resolves.toMatchObject(refused);
			}
		}
		await expect(
			act(accountPage.actions.revoke as Handler, user, { targetId: strike.id as string })
		).resolves.toMatchObject(refused);
		await world.takedowns.giveStrike({ admin: user, targetId: player.id, note: 'Spam' });
		await world.takedowns.suspend({ admin, targetId: colleague.id, note: 'Spam' });
	});
});

describe('roles', () => {
	function choose(by: SessionUser, targetId: string, fields: Record<string, string | string[]>) {
		return act(accountPage.actions.role as Handler, by, { targetId, ...fields });
	}

	async function roleOf(userId: string): Promise<string> {
		const [role] = await queryRows<string>(
			world.surreal,
			surql`SELECT VALUE role FROM ${userRecord(userId)}`
		);
		return role;
	}

	function logged() {
		return queryRows(
			world.surreal,
			surql`SELECT actorName, targetLabel, note FROM moderationLog WHERE action = 'change role'`
		);
	}

	it('are given and taken by admins, with every change in the log', async () => {
		const rights = { role: 'moderator', permission: ['strikes', 'reports', 'nonsense'] };

		await choose(admin, player.id, rights);
		expect(await roleOf(player.id)).toBe('moderator');
		expect(await permissionsOf(world.surreal, player.id)).toEqual([
			'reports',
			'accounts',
			'strikes'
		]);
		await choose(admin, player.id, { role: 'user' });
		expect(await permissionsOf(world.surreal, player.id)).toEqual([]);
		expect(await roleOf(player.id)).toBe('user');
		expect(await logged()).toEqual(
			expect.arrayContaining([
				{
					actorName: 'admin',
					targetLabel: 'player',
					note: 'Limited rights: Reports, Accounts, Strikes'
				},
				{ actorName: 'admin', targetLabel: 'player', note: 'Ordinary account' }
			])
		);
	});

	it('make a full admin only when confirmed, who can be taken back', async () => {
		await expect(choose(admin, player.id, { role: 'admin' })).resolves.toMatchObject({
			status: 400
		});
		expect(await roleOf(player.id)).toBe('user');

		await choose(admin, player.id, { role: 'admin', confirmed: 'yes' });
		expect(await roleOf(player.id)).toBe('admin');
		await choose(admin, player.id, { role: 'moderator', permission: 'log' });
		expect(await roleOf(player.id)).toBe('moderator');
	});

	it('refuse the own role, no rights at all, and suspended accounts', async () => {
		await expect(choose(admin, admin.id, { role: 'user' })).resolves.toMatchObject({
			status: 403
		});
		await expect(choose(admin, player.id, { role: 'moderator' })).resolves.toMatchObject({
			status: 400
		});
		await world.takedowns.suspend({ admin, targetId: player.id, note: 'Spam' });
		await expect(
			choose(admin, player.id, { role: 'moderator', permission: 'log' })
		).resolves.toMatchObject({ status: 409 });
		expect(await roleOf(admin.id)).toBe('admin');
		expect(await roleOf(player.id)).toBe('user');
	});

	it('keep an admin when two take the role from each other at once', async () => {
		const second = await world.createUser('second', 'admin');
		const change = (by: SessionUser, targetId: string) =>
			setRole(
				world.surreal,
				{ admin: by, targetId, note: '' },
				{ role: 'user', permissions: [], confirmed: false }
			);

		const results = await Promise.allSettled([change(admin, second.id), change(second, admin.id)]);

		expect(results.map((result) => result.status)).toEqual(['fulfilled', 'rejected']);
		expect(await roleOf(admin.id)).toBe('admin');
	});
});
