import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

const port = 4173;
const gitHubPort = 4174;
const baseURL = `http://localhost:${port}`;

// Set once, so that the test workers see the same database and mail catcher as the server
process.env.E2E_SURREALDB_DATABASE ||= `e2e_${randomBytes(6).toString('hex')}`;
process.env.MAILPIT_URL ||= 'http://127.0.0.1:18025';

/** The server under test. It needs the services of compose.dev.yaml. */
const serverEnvironment = {
	ORIGIN: baseURL,
	PORT: String(port),
	HOST: '127.0.0.1',
	BODY_SIZE_LIMIT: '41M',
	BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
	SURREALDB_URL: process.env.TEST_SURREALDB_URL || 'ws://127.0.0.1:18000/rpc',
	SURREALDB_NAMESPACE: 'autochartTest',
	SURREALDB_DATABASE: process.env.E2E_SURREALDB_DATABASE,
	SURREALDB_USERNAME: 'app',
	SURREALDB_PASSWORD: 'app',
	SURREALDB_ROOT_USERNAME: process.env.TEST_SURREALDB_ROOT_USERNAME || 'root',
	SURREALDB_ROOT_PASSWORD: process.env.TEST_SURREALDB_ROOT_PASSWORD || 'root',
	SMTP_HOST: '127.0.0.1',
	SMTP_PORT: process.env.TEST_SMTP_PORT || '11025',
	MAIL_FROM: 'Autochart <no-reply@example.org>',
	DATA_DIRECTORY: join(tmpdir(), 'autochart-e2e', process.env.E2E_SURREALDB_DATABASE),
	// Lets every visitor of the tests come from an address of their own, see `joinAndConfirm`
	TRUST_CLOUDFLARE: 'true',
	TURNSTILE_SITE_KEY: '',
	TURNSTILE_SECRET_KEY: '',
	BASIC_SHOWS: 'true',
	POSTHOG_KEY: 'phc_test',
	FEEDBACK_REPOSITORY: 'owner/site',
	FEEDBACK_TOKEN: 'unused',
	FEEDBACK_API_URL: `http://127.0.0.1:${gitHubPort}`
};
Object.assign(process.env, { E2E_SERVER_ENVIRONMENT: JSON.stringify(serverEnvironment) });

let expectTimeout = 5_000;
if (process.env.CI) {
	// Publishing and loading a 3D view take longer on the small machines without a graphics card
	expectTimeout = 20_000;
}

export default defineConfig({
	expect: { timeout: expectTimeout },
	// The browsers draw the 3D views without a graphics card, so more of them only slow each other down
	workers: 4,
	use: {
		baseURL,
		// Nothing from the tests may reach the real statistics
		launchOptions: { args: ['--host-resolver-rules=MAP *.posthog.com ~NOTFOUND'] }
	},
	webServer: [
		{
			command: `node tests/support/fakeGitHub.ts ${gitHubPort}`,
			url: `http://127.0.0.1:${gitHubPort}/issues`
		},
		{
			command: 'bun run build && node server/prepareDatabase.js && node server/index.js',
			url: `${baseURL}/api/health`,
			env: serverEnvironment,
			timeout: 180_000
		}
	],
	testMatch: '**/*.e2e.{ts,js}'
});
