/** Better Auth in the browser, and the messages shown when it fails. */
import { createAuthClient } from 'better-auth/svelte';

export const authClient = createAuthClient();

export interface AuthFailure {
	status?: number;
	code?: string;
	message?: string;
}

const socialFailures: Record<string, string> = {
	access_denied: 'The sign-in was cancelled.',
	account_not_linked:
		'There already is an account with this mail address. Sign in with your password instead.',
	email_not_found: 'The service did not share a mail address, which an account needs.',
	email_not_verified: 'Confirm your mail address first. We have sent you a link.',
	account_suspended: 'This account is suspended.'
};

/** For the code a failed sign-in through another service comes back with. */
export function socialFailureMessage(code: string | null): string {
	if (code === null) return '';
	return socialFailures[code.toLowerCase()] || 'The sign-in did not work. Please try again.';
}

export function failureMessage(failure: AuthFailure): string {
	if (failure.status === 429) return 'Too many attempts. Wait a little and try again.';
	if (failure.code === 'SESSION_EXPIRED') {
		return 'For your safety, sign out and in again first.';
	}
	if (failure.code === 'EMAIL_NOT_VERIFIED') {
		return 'Confirm your mail address first. We have sent you a new link.';
	}
	if (failure.message) return failure.message;
	return 'That did not work. Please try again.';
}
