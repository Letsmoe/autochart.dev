/** Publishing without the limits on uploads, on the site and with a linked token. */
import { surql } from 'surrealdb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ActivityLog } from '#lib/server/activity/activityLog.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryRows } from '#lib/server/db/client.ts';
import { Headsets } from '#lib/server/headsets/headsets.ts';
import { RateLimiter } from '#lib/server/security/rateLimiter.ts';
import { levelLimits } from '#lib/shared/catalogue.ts';
import { createLevelUpload, ownSong } from '../support/levelFixture';
import { createTakedownWorld, siteAddress, type TakedownWorld } from '../support/takedownWorld';

const running = vi.hoisted((): { services: object } => ({ services: {} }));
vi.mock('#lib/server/app.ts', () => ({ services: () => running.services }));

const accountPage = await import('../../src/routes/(site)/admin/accounts/[id]/+page.server.ts');
const published = await import('../../src/routes/api/v1/headset/published/+server.ts');
const levelsRoute = await import('../../src/routes/api/levels/+server.ts');

type Handler = (event: never) => unknown;

const { levelsPerUser } = levelLimits;
let world: TakedownWorld;
let headsets: Headsets;
let admin: SessionUser;
let maker: SessionUser;

beforeEach(async () => {
	world = await createTakedownWorld();
	headsets = new Headsets(world.surreal);
	running.services = {
		surreal: world.surreal,
		levels: world.levels,
		openLevels: world.sharing.open,
		headsets,
		activity: new ActivityLog(world.surreal, () => new Date()),
		settings: { uploadsEnabled: true },
		limits: { uploads: new RateLimiter(1, 60_000), modApi: new RateLimiter(100, 60_000) }
	};
	admin = await world.createUser('admin', 'admin');
	maker = await world.createUser('maker');
});

afterEach(async () => {
	levelLimits.levelsPerUser = levelsPerUser;
	await world.close();
});

function levelForm(songName: string): FormData {
	const form = new FormData();
	const fields = { title: songName, visibility: 'public', mayShare: 'yes', ...ownSong };
	for (const [name, value] of Object.entries(fields)) form.append(name, value);
	form.append('archive', new File([new Uint8Array(createLevelUpload({ songName }))], 'level.zip'));
	return form;
}

async function send(handler: Handler, body: FormData, locals: object, headers = {}) {
	const request = new Request(siteAddress, { method: 'POST', body, headers });
	return (await handler({ locals, request, params: {} } as never)) as Response;
}

function publishOnSite(songName: string) {
	return send(levelsRoute.POST, levelForm(songName), { user: maker });
}

function publishWith(token: string, songName: string) {
	const headers = { authorization: `Bearer ${token}` };
	const locals = { clientAddress: '198.51.100.1' };
	return send(published.POST, levelForm(songName), locals, headers);
}

function decide(action: unknown, user: SessionUser) {
	const form = new FormData();
	form.append('targetId', maker.id);
	return send(action as Handler, form, { user });
}

async function linkedToken(): Promise<string> {
	const { code, secret } = await headsets.startLink();
	await headsets.approve(maker.id, code);
	const claimed = await headsets.claim(secret);
	return claimed!.token;
}

it('go past every limit once an admin allows them, until they are stopped', async () => {
	levelLimits.levelsPerUser = 1;
	const token = await linkedToken();
	expect((await publishWith(token, 'Too early')).status).toBe(403);
	expect((await publishOnSite('First')).status).toBe(201);
	expect((await publishOnSite('Second')).status).toBe(429);

	await decide(accountPage.actions.allowBulkUploads, admin);
	expect((await publishOnSite('Second')).status).toBe(201);
	const answered = await publishWith(token, 'Third');
	expect(answered.status).toBe(201);
	const { id } = (await answered.json()) as { id: string };
	expect(await world.level(id)).toMatchObject({ ownerId: maker.id, title: 'Third' });

	await decide(accountPage.actions.stopBulkUploads, admin);
	expect((await publishWith(token, 'Too late')).status).toBe(403);
	expect((await publishOnSite('Too late')).status).toBe(429);
	const logged = await queryRows<string>(
		world.surreal,
		surql`SELECT VALUE action FROM moderationLog ORDER BY action`
	);
	expect(logged).toEqual(['allow bulk uploads', 'stop bulk uploads']);
});

it('are for full admins to allow', async () => {
	const moderator: SessionUser = { ...maker, role: 'moderator', permissions: ['accounts'] };
	await expect(decide(accountPage.actions.allowBulkUploads, moderator)).rejects.toMatchObject({
		status: 404
	});
	expect((await publishWith(await linkedToken(), 'Not allowed')).status).toBe(403);
});
