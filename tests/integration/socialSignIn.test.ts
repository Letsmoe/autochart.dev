import { generateKeyPairSync, sign } from 'node:crypto';
import { surql } from 'surrealdb';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { hasPassword } from '#lib/server/auth/accounts.ts';
import { readSocialSettings } from '#lib/server/auth/socialProviders.ts';
import { queryRows } from '#lib/server/db/client.ts';
import { createAuthHarness, sessionCookie } from '../support/authHarness';

let harness: Awaited<ReturnType<typeof createAuthHarness>>;

beforeAll(async () => {
	harness = await createAuthHarness();
});
afterAll(() => harness.remove());
afterEach(() => vi.unstubAllGlobals());

interface GithubPerson {
	id: number;
	name: string;
	email: string;
	verified: boolean;
}

/** Answers in GitHub's place; every other request, such as to the database, goes through. */
function actAsGithub({ id, name, email, verified }: GithubPerson) {
	const answers = new Map<string, unknown>([
		[
			'https://github.com/login/oauth/access_token',
			{ access_token: 'token', token_type: 'bearer' }
		],
		['https://api.github.com/user', { id, name, email, login: 'player' }],
		['https://api.github.com/user/emails', [{ email, verified, primary: true }]]
	]);
	const passOn = globalThis.fetch;
	vi.stubGlobal('fetch', (input: string | URL | Request, init?: RequestInit) => {
		const answer = answers.get(new Request(input).url);
		if (answer === undefined) return passOn(input, init);
		return Promise.resolve(Response.json(answer));
	});
}

async function signInWithGithub(address: string): Promise<Response> {
	const headers = { 'x-autochart-client-address': address };
	const body = { provider: 'github', callbackURL: '/', newUserCallbackURL: '/settings?welcome' };
	const started = await harness.request('/api/auth/sign-in/social', body, headers);
	const { url } = (await started.json()) as { url: string };
	const state = String(new URL(url).searchParams.get('state'));
	const callback = `/api/auth/callback/github?code=code&state=${encodeURIComponent(state)}`;
	return harness.request(callback, undefined, { ...headers, cookie: sessionCookie(started) });
}

async function userWith(email: string) {
	const found = await queryRows<{ id: { id: string }; name: string }>(
		harness.surreal,
		surql`SELECT id, name FROM user WHERE email = ${email}`
	);
	return found[0];
}

describe('signing in through GitHub', () => {
	it('creates an account without a password and leads to its settings', async () => {
		const email = 'octo@example.org';
		actAsGithub({ id: 1, name: 'x'.repeat(60), email, verified: true });
		const response = await signInWithGithub('198.51.100.30');

		expect(response.headers.get('location')).toContain('/settings?welcome');
		expect(sessionCookie(response)).toContain('session_token');
		const user = await userWith(email);
		expect(user.name).toHaveLength(40);
		expect(await hasPassword(harness.surreal, user.id.id)).toBe(false);
	});

	it('asks for confirmation of an address GitHub has not confirmed', async () => {
		const email = 'unconfirmed@example.org';
		actAsGithub({ id: 2, name: 'Player', email, verified: false });
		const response = await signInWithGithub('198.51.100.31');

		expect(response.headers.get('location')).toContain('error=');
		expect(sessionCookie(response)).not.toContain('session_token=');
		expect(harness.mails.at(-1)?.recipient).toBe(email);
	});

	it('does not hand over an account to an unconfirmed address', async () => {
		const email = 'owner@example.org';
		const address = '198.51.100.32';
		const account = { name: 'Owner', email, password: 'correct horse battery' };
		await harness.request('/api/auth/sign-up/email', account, {
			'x-autochart-client-address': address
		});
		await harness.followMailedLink(email);
		actAsGithub({ id: 3, name: 'Somebody', email, verified: false });
		const response = await signInWithGithub(address);

		expect(response.headers.get('location')).toContain('error=account_not_linked');
		expect(sessionCookie(response)).not.toContain('session_token=');
	});

	it('refuses a suspended account', async () => {
		const email = 'suspended@example.org';
		actAsGithub({ id: 4, name: 'Player', email, verified: true });
		await signInWithGithub('198.51.100.33');
		await harness.surreal.query(surql`UPDATE user SET suspended = true WHERE email = ${email}`);
		const response = await signInWithGithub('198.51.100.33');

		expect(response.headers.get('location')).toContain('error=ACCOUNT_SUSPENDED');
	});
});

const googleKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });

/** What Google's banner hands to the site, signed by `googleKeys`. */
function googleIdToken(email: string, audience = 'test-google-client'): string {
	const now = Math.floor(Date.now() / 1000);
	const claims = {
		iss: 'https://accounts.google.com',
		aud: audience,
		sub: `google-${email}`,
		email,
		email_verified: true,
		name: 'Player',
		iat: now,
		exp: now + 600
	};
	const signed = [{ alg: 'RS256', kid: 'test-key' }, claims]
		.map((part) => Buffer.from(JSON.stringify(part)).toString('base64url'))
		.join('.');
	const signature = sign('RSA-SHA256', Buffer.from(signed), googleKeys.privateKey);
	return `${signed}.${signature.toString('base64url')}`;
}

function publishGoogleKeys() {
	const key = { ...googleKeys.publicKey.export({ format: 'jwk' }), kid: 'test-key', alg: 'RS256' };
	const passOn = globalThis.fetch;
	vi.stubGlobal('fetch', (input: string | URL | Request, init?: RequestInit) => {
		const { hostname } = new URL(new Request(input).url);
		if (hostname !== 'www.googleapis.com') return passOn(input, init);
		return Promise.resolve(Response.json({ keys: [key] }));
	});
}

function useGoogleBanner(idToken: string, address: string): Promise<Response> {
	const headers = { 'x-autochart-client-address': address };
	return harness.request('/api/auth/one-tap/callback', { idToken }, headers);
}

describe("Google's banner", () => {
	it('signs in to the account with the address', async () => {
		const email = 'banner@example.org';
		actAsGithub({ id: 5, name: 'Player', email, verified: true });
		await signInWithGithub('198.51.100.34');
		publishGoogleKeys();
		const response = await useGoogleBanner(googleIdToken(email), '198.51.100.34');

		expect(response.status).toBe(200);
		expect(sessionCookie(response)).toContain('session_token');
	});

	it('creates no account, as nobody has seen the terms', async () => {
		const email = 'newcomer@example.org';
		publishGoogleKeys();
		const response = await useGoogleBanner(googleIdToken(email), '198.51.100.35');

		expect(response.status).toBe(401);
		expect(await userWith(email)).toBeUndefined();
	});

	it('refuses what Google signed for another site', async () => {
		publishGoogleKeys();
		const idToken = googleIdToken('banner@example.org', 'another-client');
		const response = await useGoogleBanner(idToken, '198.51.100.36');

		expect(response.status).toBe(400);
		expect(sessionCookie(response)).not.toContain('session_token=');
	});
});

describe('settings for other services', () => {
	it('offers only services with both keys', () => {
		const environment = {
			GOOGLE_CLIENT_ID: 'id',
			GOOGLE_CLIENT_SECRET: 'secret',
			FACEBOOK_CLIENT_ID: 'id'
		};
		expect(Object.keys(readSocialSettings(environment))).toEqual(['google']);
	});
});
