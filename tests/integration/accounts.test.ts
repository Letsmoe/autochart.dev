import { BoundQuery, Surreal, surql } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { queryRows } from '#lib/server/db/client.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { createAuthHarness, sessionCookie } from '../support/authHarness';
import { testDatabaseSettings } from '../support/testDatabase';

const password = 'correct horse battery';
let harness: Awaited<ReturnType<typeof createAuthHarness>>;

beforeAll(async () => {
	harness = await createAuthHarness();
});
afterAll(() => harness.remove());

/** Each test counts against the rate limits from an address of its own. */
function from(address: string, cookie = '') {
	return { 'x-autochart-client-address': address, cookie };
}

async function signUp(email: string, address: string, extra: object = {}) {
	const body = { name: 'Player', email, password, ...extra };
	return harness.request('/api/auth/sign-up/email', body, from(address));
}

async function signIn(email: string, address: string, attempt: string = password) {
	const body = { email, password: attempt };
	return harness.request('/api/auth/sign-in/email', body, from(address));
}

async function createConfirmedUser(email: string, address: string): Promise<string> {
	await signUp(email, address);
	await harness.followMailedLink(email);
	return sessionCookie(await signIn(email, address));
}

describe('accounts', () => {
	it('lets an account sign in only after its address is confirmed', async () => {
		await signUp('new@example.org', '198.51.100.1');
		expect((await signIn('new@example.org', '198.51.100.1')).status).toBe(403);

		await harness.followMailedLink('new@example.org');
		const signedIn = await signIn('new@example.org', '198.51.100.1');
		expect(signedIn.status).toBe(200);
		expect(sessionCookie(signedIn)).toContain('session_token');
	});

	it('offers the wanted page after a confirmation that a sign-in asked for', async () => {
		const address = '198.51.100.40';
		await signUp('late@example.org', address);
		const body = { email: 'late@example.org', password, callbackURL: '/my-levels' };
		await harness.request('/api/auth/sign-in/email', body, from(address));

		const confirmed = await harness.followMailedLink('late@example.org');
		expect(confirmed.headers.get('location')).toBe('/email-confirmed?next=%2Fmy-levels');
	});

	it('answers a sign-up for a taken address like any other and tells the owner by mail', async () => {
		const first = await signUp('taken@example.org', '198.51.100.2');
		const second = await signUp('taken@example.org', '198.51.100.2');

		expect(second.status).toBe(first.status);
		const firstBody = (await first.json()) as { user: object };
		const secondBody = (await second.json()) as { user: object };
		expect(Object.keys(secondBody.user).sort()).toEqual(Object.keys(firstBody.user).sort());
		expect(harness.mails.at(-1)?.subject).toBe('You already have an account');
	});

	it('refuses a bad name the same way for a taken address', async () => {
		const name = 'x'.repeat(41);
		const taken = await signUp('taken@example.org', '198.51.100.15', { name });
		const free = await signUp('unused@example.org', '198.51.100.15', { name });

		expect(taken.status).toBe(400);
		expect(free.status).toBe(400);
	});

	it('does not take a role from the visitor', async () => {
		await signUp('sneaky@example.org', '198.51.100.3', { role: 'admin', suspended: false });
		const roles = await queryRows<string>(
			harness.surreal,
			surql`SELECT VALUE role FROM user WHERE email = 'sneaky@example.org'`
		);
		expect(roles).not.toContain('admin');
	});

	it('answers the same to a forgotten password whether or not the account exists', async () => {
		await createConfirmedUser('known@example.org', '198.51.100.4');
		const ask = (email: string) =>
			harness.request('/api/auth/request-password-reset', { email }, from('198.51.100.5'));
		const known = await ask('known@example.org');
		const unknown = await ask('unknown@example.org');

		expect(unknown.status).toBe(known.status);
		expect(await unknown.json()).toEqual(await known.json());
		expect(harness.mails.filter((mail) => mail.recipient === 'unknown@example.org')).toEqual([]);
	});

	it('resets a password through the mailed link and ends other sessions', async () => {
		const cookie = await createConfirmedUser('reset@example.org', '198.51.100.6');
		const body = { email: 'reset@example.org', redirectTo: '/reset-password' };
		await harness.request('/api/auth/request-password-reset', body, from('198.51.100.6'));
		const redirect = await harness.followMailedLink('reset@example.org');
		const token = new URL(String(redirect.headers.get('location'))).searchParams.get('token');

		const newPassword = 'another long password';
		await harness.request('/api/auth/reset-password', { token, newPassword });

		const session = await harness.request('/api/auth/get-session', undefined, { cookie });
		expect(await session.json()).toBeNull();
		expect((await signIn('reset@example.org', '198.51.100.7', newPassword)).status).toBe(200);
	});

	it('limits sign-in attempts per address', async () => {
		const statuses: number[] = [];
		for (let attempt = 0; attempt < 7; attempt += 1) {
			const response = await signIn('known@example.org', '198.51.100.8', 'wrong password');
			statuses.push(response.status);
		}
		expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
		expect(statuses.slice(5)).toEqual([429, 429]);
	});

	it('changes the mail address only after both mails are followed', async () => {
		const cookie = await createConfirmedUser('old@example.org', '198.51.100.9');
		const body = { newEmail: 'moved@example.org' };
		await harness.request('/api/auth/change-email', body, from('198.51.100.9', cookie));
		await harness.followMailedLink('old@example.org');
		await harness.followMailedLink('moved@example.org');

		expect((await signIn('moved@example.org', '198.51.100.10')).status).toBe(200);
	});

	it('does not tell whether the new mail address is taken', async () => {
		const cookie = await createConfirmedUser('changer@example.org', '198.51.100.11');
		const change = (newEmail: string) =>
			harness.request('/api/auth/change-email', { newEmail }, from('198.51.100.11', cookie));
		const free = await change('free@example.org');
		const taken = await change('known@example.org');

		expect(taken.status).toBe(free.status);
		expect(await taken.json()).toEqual(await free.json());
	});

	it('changes the password only with the current one', async () => {
		const cookie = await createConfirmedUser('pass@example.org', '198.51.100.12');
		const change = (currentPassword: string) =>
			harness.request(
				'/api/auth/change-password',
				{ currentPassword, newPassword: 'a brand new password' },
				from('198.51.100.12', cookie)
			);

		expect((await change('not the password')).status).toBe(400);
		expect((await change(password)).status).toBe(200);
	});

	it('deletes an account after removing its content', async () => {
		const cookie = await createConfirmedUser('leaving@example.org', '198.51.100.13');
		const response = await harness.request(
			'/api/auth/delete-user',
			{ password },
			from('198.51.100.13', cookie)
		);

		expect(response.status).toBe(200);
		expect(harness.removedUsers).toHaveLength(1);
		expect((await signIn('leaving@example.org', '198.51.100.13')).status).toBe(401);
	});

	it('refuses new sessions for a suspended account', async () => {
		await createConfirmedUser('banned@example.org', '198.51.100.14');
		await harness.surreal.query(
			surql`UPDATE user SET suspended = true, suspendedUntil = d'2100-02-03T00:00:00Z',
				suspensionReason = 'Spam in the comments' WHERE email = 'banned@example.org'`
		);

		const response = await signIn('banned@example.org', '198.51.100.14');
		expect(response.status).toBe(403);
		const { message } = (await response.json()) as { message: string };
		expect(message).toContain('2100');
		expect(message).toContain('Spam in the comments');
	});
});

describe('database', () => {
	it('applies each migration once', async () => {
		expect(await runMigrations(harness.surreal)).toEqual([]);
	});

	it('gives nothing to a connection without a sign-in', async () => {
		const [current] = (await harness.surreal.query(
			new BoundQuery('RETURN session::db()')
		)) as string[];
		const anonymous = new Surreal();
		await anonymous.connect(testDatabaseSettings.url, {
			namespace: testDatabaseSettings.namespace,
			database: current
		});

		await expect(anonymous.query(surql`SELECT * FROM user`)).rejects.toThrow();
		await anonymous.close();
	});
});
