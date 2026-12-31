/** The server's configuration, read from environment variables. A missing required one throws. */
import { readFileSync } from 'node:fs';
import { readSocialSettings, type SocialSettings } from './auth/socialProviders';
import type { DatabaseSettings } from './db/client';
import type { FeedbackSettings } from './feedback/feedbackIssues';
import type { DiscordSettings } from './friends/discordLinks';
import { isComplete, readOperatorDetails, type OperatorDetails } from './operator';
import { readStorageSettings, type StorageSettings } from './storage/storageSettings';
import type { CloudflareSettings } from './takedowns/cloudflare';
import { readTakedownRules, type TakedownRules } from './takedowns/rules';
import { defaultTexts, type TakedownTexts } from './takedowns/texts';

export type Environment = Record<string, string | undefined>;

export interface MailSettings {
	host: string;
	port: number;
	secure: boolean;
	username: string;
	password: string;
	from: string;
}

export interface TurnstileSettings {
	siteKey: string;
	secretKey: string;
}

export interface Settings {
	origin: string;
	authSecret: string;
	database: DatabaseSettings;
	mail: MailSettings;
	storage: StorageSettings;
	trustCloudflare: boolean;
	/** Absent when no keys are configured. */
	turnstile: TurnstileSettings | undefined;
	social: SocialSettings;
	/** Absent when Discord accounts cannot be linked. */
	discord: DiscordSettings | undefined;
	/** Without it, published files are cached only briefly. */
	cloudflare: CloudflareSettings | undefined;
	operator: OperatorDetails;
	/** Absent when there is no page for donations. */
	donationUrl: string | undefined;
	/** Absent when there are no usage statistics. */
	posthogKey: string | undefined;
	/** Absent when there is no feedback form. */
	feedback: FeedbackSettings | undefined;
	/** Whether the editor can have a first light show generated. */
	offersBasicShows: boolean;
	/** Off in production until the operator's details are set. */
	uploadsEnabled: boolean;
	takedownRules: TakedownRules;
	takedownTexts: TakedownTexts;
}

function required(environment: Environment, name: string): string {
	const value = environment[name];
	if (!value) {
		throw new Error(`The environment variable ${name} is not set`);
	}
	return value;
}

function valueOr(environment: Environment, name: string, fallback: string): string {
	const value = environment[name];
	if (!value) return fallback;
	return value;
}

export function readDatabaseSettings(environment: Environment): DatabaseSettings {
	return {
		url: required(environment, 'SURREALDB_URL'),
		namespace: required(environment, 'SURREALDB_NAMESPACE'),
		database: required(environment, 'SURREALDB_DATABASE'),
		username: required(environment, 'SURREALDB_USERNAME'),
		password: required(environment, 'SURREALDB_PASSWORD')
	};
}

function readTurnstileSettings(environment: Environment): TurnstileSettings | undefined {
	const siteKey = environment.TURNSTILE_SITE_KEY;
	const secretKey = environment.TURNSTILE_SECRET_KEY;
	if (!siteKey || !secretKey) return undefined;
	return { siteKey, secretKey };
}

function readDiscordSettings(environment: Environment): DiscordSettings | undefined {
	const clientId = environment.DISCORD_CLIENT_ID;
	const clientSecret = environment.DISCORD_CLIENT_SECRET;
	const url = valueOr(environment, 'DISCORD_URL', 'https://discord.com');
	if (!clientId || !clientSecret) return undefined;
	return { clientId, clientSecret, url };
}

function readCloudflareSettings(environment: Environment): CloudflareSettings | undefined {
	const apiToken = environment.CLOUDFLARE_API_TOKEN;
	const zoneId = environment.CLOUDFLARE_ZONE_ID;
	if (!apiToken || !zoneId) return undefined;
	return { apiToken, zoneId };
}

function readDonationUrl(environment: Environment): string | undefined {
	const address = environment.DONATION_URL;
	if (!address) return undefined;
	if (!address.startsWith('https://') || !URL.canParse(address)) {
		throw new Error('DONATION_URL has to be an https address');
	}
	return address;
}

function readFeedbackSettings(environment: Environment): FeedbackSettings | undefined {
	const repository = environment.FEEDBACK_REPOSITORY;
	const token = environment.FEEDBACK_TOKEN;
	if (!repository || !token) return undefined;
	if (!/^[\w.-]+\/[\w.-]+$/.test(repository)) {
		throw new Error('FEEDBACK_REPOSITORY has to look like owner/name');
	}
	const apiUrl = valueOr(environment, 'FEEDBACK_API_URL', 'https://api.github.com');
	return { repository, token, apiUrl };
}

function readTakedownTexts(environment: Environment): TakedownTexts {
	const file = environment.TAKEDOWN_TEXTS_FILE;
	if (!file) return defaultTexts;
	return { ...defaultTexts, ...(JSON.parse(readFileSync(file, 'utf8')) as Partial<TakedownTexts>) };
}

function readMailSettings(environment: Environment): MailSettings {
	return {
		host: required(environment, 'SMTP_HOST'),
		port: Number(valueOr(environment, 'SMTP_PORT', '587')),
		secure: environment.SMTP_SECURE === 'true',
		username: valueOr(environment, 'SMTP_USERNAME', ''),
		password: valueOr(environment, 'SMTP_PASSWORD', ''),
		from: required(environment, 'MAIL_FROM')
	};
}

export function readSettings(environment: Environment): Settings {
	const authSecret = required(environment, 'BETTER_AUTH_SECRET');
	if (authSecret.length < 32) {
		throw new Error('BETTER_AUTH_SECRET needs at least 32 characters');
	}
	const operator = readOperatorDetails(environment);
	const inProduction = environment.NODE_ENV === 'production';
	return {
		origin: required(environment, 'ORIGIN').replace(/\/+$/, ''),
		authSecret,
		database: readDatabaseSettings(environment),
		mail: readMailSettings(environment),
		storage: readStorageSettings(environment),
		trustCloudflare: environment.TRUST_CLOUDFLARE === 'true',
		turnstile: readTurnstileSettings(environment),
		social: readSocialSettings(environment),
		discord: readDiscordSettings(environment),
		cloudflare: readCloudflareSettings(environment),
		operator,
		donationUrl: readDonationUrl(environment),
		posthogKey: environment.POSTHOG_KEY || undefined,
		feedback: readFeedbackSettings(environment),
		offersBasicShows: environment.BASIC_SHOWS === 'true',
		uploadsEnabled: !inProduction || isComplete(operator),
		takedownRules: readTakedownRules(environment),
		takedownTexts: readTakedownTexts(environment)
	};
}
