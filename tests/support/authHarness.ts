import { createAuth } from '#lib/server/auth/auth.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
import type { MailContent } from '#lib/server/mail/templates.ts';
import { clientAddressHeader } from '#lib/server/security/clientAddress.ts';
import { readSettings, type Settings } from '#lib/server/settings.ts';
import { createTestDatabase, testDatabaseSettings } from './testDatabase';

export const origin = 'http://localhost:4000';

export interface SentMail extends MailContent {
	recipient: string;
}

const settings: Settings = {
	...readSettings({
		ORIGIN: origin,
		BETTER_AUTH_SECRET: 'test-secret-that-is-long-enough-for-the-check',
		SURREALDB_URL: 'unused',
		SURREALDB_NAMESPACE: 'unused',
		SURREALDB_DATABASE: 'unused',
		SURREALDB_USERNAME: 'unused',
		SURREALDB_PASSWORD: 'unused',
		SMTP_HOST: 'unused',
		MAIL_FROM: 'unused',
		GITHUB_CLIENT_ID: 'test-client',
		GITHUB_CLIENT_SECRET: 'test-client-secret',
		GOOGLE_CLIENT_ID: 'test-google-client',
		GOOGLE_CLIENT_SECRET: 'test-client-secret'
	}),
	database: testDatabaseSettings
};

/** Better Auth on a fresh database, driven through its HTTP handler so rate limits apply. */
export async function createAuthHarness() {
	const { surreal, remove } = await createTestDatabase();
	await runMigrations(surreal);
	const mails: SentMail[] = [];
	const removedUsers: string[] = [];
	const auth = createAuth({
		settings,
		surreal,
		mailer: {
			send: (recipient, content) => mails.push({ recipient, ...content }),
			deliver: (recipient, content) => {
				mails.push({ recipient, ...content });
				return Promise.resolve();
			}
		},
		removeUserContent: (userId) => {
			removedUsers.push(userId);
			return Promise.resolve();
		}
	});

	async function request(path: string, body?: object, headers: Record<string, string> = {}) {
		const init: RequestInit = {
			headers: { origin, [clientAddressHeader]: '203.0.113.1', ...headers }
		};
		if (body) {
			init.method = 'POST';
			init.body = JSON.stringify(body);
			init.headers = { ...init.headers, 'content-type': 'application/json' };
		}
		return auth.handler(new Request(new URL(path, origin), init));
	}

	/** Follows the link of the newest mail to an address. */
	async function followMailedLink(recipient: string, headers: Record<string, string> = {}) {
		const mail = mails.findLast((sent) => sent.recipient === recipient);
		const link = mail?.text.match(/http\S+/)?.[0];
		if (!link) throw new Error(`No mail with a link went to ${recipient}`);
		return auth.handler(new Request(link, { headers: { origin, ...headers } }));
	}

	return { auth, surreal, remove, mails, removedUsers, request, followMailedLink };
}

export function sessionCookie(response: Response): string {
	return response.headers
		.getSetCookie()
		.map((cookie) => cookie.split(';')[0])
		.join('; ');
}
