import { defineEnvVars } from '@sveltejs/kit/env';

/** The build runs without values. `#lib/server/settings` refuses to start without what it needs. */
const optional = (value: string | undefined) => value;

export const variables = defineEnvVars({
	ORIGIN: {
		description: 'Public address of the site, e.g. `http://localhost:5173`.',
		schema: optional
	},
	BETTER_AUTH_SECRET: {
		description: 'At least 32 random characters, used to sign tokens.',
		schema: optional
	},
	SURREALDB_URL: {
		description: 'Address of the database, e.g. `ws://127.0.0.1:8000/rpc`.',
		schema: optional
	},
	SURREALDB_NAMESPACE: { description: 'Namespace in the database.', schema: optional },
	SURREALDB_DATABASE: { description: 'Name of the database.', schema: optional },
	SURREALDB_USERNAME: {
		description: 'User the app signs in to the database with.',
		schema: optional
	},
	SURREALDB_PASSWORD: { description: 'Password of that user.', schema: optional },
	SMTP_HOST: { description: 'Mail server.', schema: optional },
	SMTP_PORT: { description: 'Port of the mail server.', schema: optional },
	SMTP_SECURE: { description: '`true` for TLS from the start (port 465).', schema: optional },
	SMTP_USERNAME: { description: 'Leave out for a server without sign-in.', schema: optional },
	SMTP_PASSWORD: { description: 'Password for the mail server.', schema: optional },
	MAIL_FROM: {
		description: 'Sender of the mails, e.g. `AutoChart <no-reply@example.org>`.',
		schema: optional
	},
	R2_ENDPOINT: {
		description: 'S3 address of the Cloudflare account that holds the uploaded files.',
		schema: optional
	},
	R2_BUCKET: { description: 'Name of the private R2 bucket.', schema: optional },
	R2_ACCESS_KEY_ID: {
		description: 'Key of an R2 token that may read and write the bucket.',
		schema: optional
	},
	R2_SECRET_ACCESS_KEY: { description: 'Secret of that R2 token.', schema: optional },
	DATA_DIRECTORY: {
		description: 'Folder for uploaded files while no R2 bucket is set.',
		schema: optional
	},
	TRUST_CLOUDFLARE: {
		description: '`true` only if every request comes through Cloudflare: trusts CF-Connecting-IP.',
		schema: optional
	},
	TURNSTILE_SITE_KEY: { description: 'Cloudflare Turnstile; off when empty.', schema: optional },
	TURNSTILE_SECRET_KEY: { description: 'Cloudflare Turnstile; off when empty.', schema: optional },
	GOOGLE_CLIENT_ID: { description: 'Sign-in with Google; off when empty.', schema: optional },
	GOOGLE_CLIENT_SECRET: { description: 'Sign-in with Google; off when empty.', schema: optional },
	FACEBOOK_CLIENT_ID: { description: 'Sign-in with Facebook; off when empty.', schema: optional },
	FACEBOOK_CLIENT_SECRET: {
		description: 'Sign-in with Facebook; off when empty.',
		schema: optional
	},
	GITHUB_CLIENT_ID: { description: 'Sign-in with GitHub; off when empty.', schema: optional },
	GITHUB_CLIENT_SECRET: { description: 'Sign-in with GitHub; off when empty.', schema: optional },
	DISCORD_CLIENT_ID: {
		description: 'Linking Discord accounts for friends; off when empty.',
		schema: optional
	},
	DISCORD_CLIENT_SECRET: {
		description: 'Linking Discord accounts for friends; off when empty.',
		schema: optional
	},
	DISCORD_URL: { description: 'Address of Discord, another one only for tests.', schema: optional },
	OPERATOR_NAME: { description: 'Legal name of who runs the site.', schema: optional },
	OPERATOR_ADDRESS: { description: 'Postal address of the operator.', schema: optional },
	OPERATOR_EMAIL: {
		description: 'Contact address, also told about the takedown queue.',
		schema: optional
	},
	OPERATOR_PHONE: { description: 'Telephone number of the operator.', schema: optional },
	AGENT_NAME: { description: 'Designated agent for copyright notices.', schema: optional },
	AGENT_ADDRESS: { description: 'Postal address of the agent.', schema: optional },
	AGENT_EMAIL: { description: 'Mail address of the agent.', schema: optional },
	AGENT_PHONE: { description: 'Telephone number of the agent.', schema: optional },
	MAIL_PROVIDER: {
		description: 'Company that sends the mails and its country, for the privacy notice.',
		schema: optional
	},
	TERMS_DATE: { description: 'Date of the terms of use, as shown there.', schema: optional },
	BASIC_SHOWS: {
		description: '`true` lets the editor generate basic light shows, which is still experimental.',
		schema: optional
	},
	POSTHOG_KEY: {
		description: 'Project key of PostHog in the EU, for usage statistics; off when empty.',
		schema: optional
	},
	FEEDBACK_REPOSITORY: {
		description: 'GitHub repository for feedback, as `owner/name`; no form when empty.',
		schema: optional
	},
	FEEDBACK_TOKEN: {
		description: 'GitHub token that may read and write the issues of that repository.',
		schema: optional
	},
	FEEDBACK_API_URL: {
		description: 'Address of the GitHub API, only for tests or GitHub Enterprise.',
		schema: optional
	},
	DONATION_URL: {
		description: 'Page for donations, e.g. on Ko-fi; no button when empty.',
		schema: optional
	},
	CLOUDFLARE_API_TOKEN: {
		description: 'Token with the permission to purge the cache.',
		schema: optional
	},
	CLOUDFLARE_ZONE_ID: { description: 'Zone of the site in Cloudflare.', schema: optional },
	TAKEDOWN_TEXTS_FILE: {
		description: 'JSON file that replaces statement and mail texts.',
		schema: optional
	},
	TAKEDOWN_HOLIDAYS: {
		description: 'Comma separated `YYYY-MM-DD`, no business days.',
		schema: optional
	},
	TAKEDOWN_CONFIRM_HOURS: { description: 'See `.env.example`.', schema: optional },
	TAKEDOWN_COUNTER_WINDOW_DAYS: { description: 'See `.env.example`.', schema: optional },
	TAKEDOWN_RESTORE_BUSINESS_DAYS: { description: 'See `.env.example`.', schema: optional },
	TAKEDOWN_COURT_BUSINESS_DAYS: { description: 'See `.env.example`.', schema: optional },
	TAKEDOWN_STRIKE_LIMIT: { description: 'See `.env.example`.', schema: optional },
	TAKEDOWN_STRIKE_DAYS: { description: 'See `.env.example`.', schema: optional },
	TAKEDOWN_HOLD_LEVELS: { description: 'See `.env.example`.', schema: optional },
	TAKEDOWN_HOLD_DAYS: { description: 'See `.env.example`.', schema: optional },
	TAKEDOWN_RECORD_YEARS: { description: 'How long closed notices are kept.', schema: optional },
	TAKEDOWN_UNCONFIRMED_DAYS: {
		description: 'How long unconfirmed notices are kept.',
		schema: optional
	}
});
