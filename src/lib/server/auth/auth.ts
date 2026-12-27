/** Better Auth's configuration: sign-in methods, account mails, rate limits, suspension and deletion. */
import { betterAuth, type BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { captcha, oneTap } from 'better-auth/plugins';
import { surql, RecordId, type DateTime, type Surreal } from 'surrealdb';
import { queryFirst } from '#lib/server/db/client.ts';
import type { Mailer } from '#lib/server/mail/mailer.ts';
import {
	emailChangeMail,
	existingAccountMail,
	passwordResetMail,
	verificationMail
} from '#lib/server/mail/templates.ts';
import type { Settings } from '#lib/server/settings.ts';
import { surrealAdapter } from './adapter';
import { confirmationLink } from './confirmationLink';
import { socialOptions } from './socialProviders';
import { clientAddressHeader } from '#lib/server/security/clientAddress.ts';

export const passwordMinimumLength = 10;
export const nameMaximumLength = 40;

export interface AuthDependencies {
	settings: Settings;
	surreal: Surreal;
	mailer: Mailer;
	/** Removes what belongs to a user before the account goes. */
	removeUserContent: (userId: string) => Promise<void>;
	/** After every new session. */
	onSignIn?: (userId: string) => void;
	/** Added last, after the plugins that set cookies. */
	framework?: BetterAuthPlugin[];
}

const hourInSeconds = 3600;
const mailLimit = { window: hourInSeconds, max: 5 };

const rateLimitRules = {
	'/sign-in/email': { window: 60, max: 5 },
	'/sign-in/social': { window: 60, max: 10 },
	'/one-tap/callback': { window: 60, max: 10 },
	'/sign-up/email': { window: hourInSeconds, max: 5 },
	'/send-verification-email': mailLimit,
	'/request-password-reset': mailLimit,
	'/change-email': mailLimit,
	'/change-password': { window: hourInSeconds, max: 10 },
	'/delete-user': { window: hourInSeconds, max: 10 }
};

function isValidName(name: unknown): boolean {
	return typeof name === 'string' && name.trim().length > 0 && name.length <= nameMaximumLength;
}

/** Names from other services may be missing or too long. */
function storedName(name: string): string {
	const trimmed = name.trim().slice(0, nameMaximumLength).trim();
	if (trimmed.length === 0) return 'Player';
	return trimmed;
}

/**
 * Checked on the request, not on the stored record: a sign-up for a taken address stores nothing and
 * still has to refuse the same input.
 */
const validateName = createAuthMiddleware((context) => {
	const namesUser = ['/sign-up/email', '/update-user'].includes(context.path);
	const body = context.body as { name?: unknown } | undefined;
	if (!namesUser || body?.name === undefined || isValidName(body.name)) return Promise.resolve();
	throw new APIError('BAD_REQUEST', {
		message: `The name needs 1 to ${nameMaximumLength} characters.`
	});
});

interface Suspension {
	suspended: boolean;
	suspendedUntil?: DateTime;
	suspensionReason?: string;
}

/** Only for someone who has just proven that the account is theirs. */
function suspensionMessage({ suspendedUntil, suspensionReason }: Suspension): string {
	let message = 'This account is suspended.';
	if (suspendedUntil) {
		message = `This account is suspended until ${suspendedUntil.toISOString().slice(0, 10)}.`;
	}
	if (suspensionReason) message += ` Reason: ${suspensionReason}`;
	return message;
}

function turnstilePlugins(settings: Settings): BetterAuthPlugin[] {
	if (!settings.turnstile) return [];
	return [
		captcha({
			provider: 'cloudflare-turnstile',
			secretKey: settings.turnstile.secretKey,
			endpoints: ['/sign-up/email']
		})
	];
}

/** Google's banner only signs in: joining needs the page that shows the terms. */
function googleBannerPlugins(settings: Settings): BetterAuthPlugin[] {
	if (!settings.social.google) return [];
	return [oneTap({ disableSignup: true })];
}

export function createAuth(dependencies: AuthDependencies) {
	const { settings, surreal, mailer, removeUserContent, onSignIn, framework = [] } = dependencies;

	async function rejectSuspended(session: { userId: string }) {
		const user = new RecordId('user', session.userId);
		const found = await queryFirst<Suspension>(
			surreal,
			surql`SELECT suspended, suspendedUntil, suspensionReason FROM ${user}`
		);
		if (found?.suspended) {
			throw new APIError('FORBIDDEN', {
				code: 'ACCOUNT_SUSPENDED',
				message: suspensionMessage(found)
			});
		}
	}

	return betterAuth({
		appName: 'AutoChart',
		baseURL: settings.origin,
		secret: settings.authSecret,
		database: surrealAdapter(surreal),
		telemetry: { enabled: false },
		user: {
			additionalFields: {
				role: { type: 'string', defaultValue: 'user', input: false },
				suspended: { type: 'boolean', defaultValue: false, input: false }
			},
			changeEmail: {
				enabled: true,
				sendChangeEmailConfirmation({ user, newEmail, url }) {
					mailer.send(user.email, emailChangeMail(newEmail, url));
					return Promise.resolve();
				}
			},
			deleteUser: {
				enabled: true,
				beforeDelete: (user) => removeUserContent(user.id)
			}
		},
		emailAndPassword: {
			enabled: true,
			requireEmailVerification: true,
			minPasswordLength: passwordMinimumLength,
			revokeSessionsOnPasswordReset: true,
			sendResetPassword({ user, url }) {
				mailer.send(user.email, passwordResetMail(url));
				return Promise.resolve();
			},
			onExistingUserSignUp({ user }) {
				mailer.send(user.email, existingAccountMail(`${settings.origin}/sign-in`));
				return Promise.resolve();
			}
		},
		socialProviders: socialOptions(settings.social),
		account: { encryptOAuthTokens: true },
		onAPIError: { errorURL: `${settings.origin}/sign-in` },
		emailVerification: {
			sendOnSignUp: true,
			sendOnSignIn: true,
			autoSignInAfterVerification: true,
			sendVerificationEmail({ user, url }) {
				mailer.send(user.email, verificationMail(confirmationLink(url)));
				return Promise.resolve();
			}
		},
		hooks: { before: validateName },
		databaseHooks: {
			// The picture is NULL, not missing: the answer for a taken address has the same fields
			user: {
				create: {
					before: (user) =>
						Promise.resolve({ data: { ...user, name: storedName(user.name), image: null } })
				}
			},
			session: {
				create: {
					before: rejectSuspended,
					after: (session) => {
						onSignIn?.(session.userId);
						return Promise.resolve();
					}
				}
			}
		},
		rateLimit: {
			enabled: true,
			storage: 'database',
			window: 60,
			max: 100,
			customRules: rateLimitRules
		},
		advanced: { ipAddress: { ipAddressHeaders: [clientAddressHeader] } },
		plugins: [...turnstilePlugins(settings), ...googleBannerPlugins(settings), ...framework]
	});
}

export type Auth = ReturnType<typeof createAuth>;
