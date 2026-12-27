/** Roles and rights as a session carries them: never set by the visitor, and read with every request. */
import { surql } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { queryRows } from '#lib/server/db/client.ts';
import { createAuthHarness, origin, sessionCookie } from '../support/authHarness';

const running = vi.hoisted((): { services: object } => ({ services: {} }));
vi.mock('#lib/server/app.ts', () => ({ services: () => running.services }));

const { handle } = await import('../../src/hooks.server.ts');

const password = 'correct horse battery';
const address = '198.51.100.90';
const smuggled = { permissions: ['reports', 'levels'] };
let harness: Awaited<ReturnType<typeof createAuthHarness>>;

beforeAll(async () => {
	harness = await createAuthHarness();
	running.services = {
		auth: harness.auth,
		surreal: harness.surreal,
		settings: { trustCloudflare: false }
	};
});
afterAll(() => harness.remove());

function from(cookie = '') {
	return { 'x-autochart-client-address': address, cookie };
}

async function join(email: string, extra: object = {}): Promise<string> {
	const body = { name: 'Player', email, password, ...extra };
	await harness.request('/api/auth/sign-up/email', body, from());
	await harness.followMailedLink(email);
	const signedIn = await harness.request('/api/auth/sign-in/email', { email, password }, from());
	return sessionCookie(signedIn);
}

async function stored(email: string) {
	const [user] = await queryRows<{ role: string; permissions?: string[] }>(
		harness.surreal,
		surql`SELECT role, permissions FROM user WHERE email = ${email}`
	);
	return user;
}

/** The user the server sees for a request with this cookie. */
async function sessionUser(cookie: string) {
	const event = {
		url: new URL('/', origin),
		request: new Request(new URL('/', origin), { headers: { cookie } }),
		locals: {} as App.Locals,
		getClientAddress: () => address
	};
	await handle({ event: event as never, resolve: () => Promise.resolve(new Response('')) });
	return event.locals.user;
}

describe('the auth addresses', () => {
	it('give no role and no rights to who asks for them', async () => {
		const email = 'climber@example.org';
		await join(email, { ...smuggled, role: 'moderator' });
		await join(email, smuggled);
		const cookie = await join('second@example.org', smuggled);

		const asRole = await harness.request('/api/auth/update-user', { role: 'admin' }, from(cookie));
		await harness.request('/api/auth/update-user', { ...smuggled, name: 'Still me' }, from(cookie));

		expect(asRole.ok).toBe(false);
		for (const account of [email, 'second@example.org']) {
			const user = await stored(account);
			expect(user.role).toBe('user');
			expect(user.permissions).toBeUndefined();
		}
		expect((await sessionUser(cookie))?.permissions).toBeUndefined();
	});
});

describe('the rights of a session', () => {
	it('are read with every request and end at once', async () => {
		const email = 'helper@example.org';
		const cookie = await join(email);
		const change = (role: string, permissions: string[]) =>
			harness.surreal.query(
				surql`UPDATE user SET role = ${role}, permissions = ${permissions}
					WHERE email = ${email}`
			);

		await change('moderator', ['reports', 'nonsense']);
		expect(await sessionUser(cookie)).toMatchObject({
			role: 'moderator',
			permissions: ['reports']
		});
		await change('moderator', ['levels']);
		expect((await sessionUser(cookie))?.permissions).toEqual(['levels']);
		await change('user', []);
		expect(await sessionUser(cookie)).toMatchObject({ role: 'user' });
		expect((await sessionUser(cookie))?.permissions).toBeUndefined();
	});
});
