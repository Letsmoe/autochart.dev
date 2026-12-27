import { createHmac, timingSafeEqual } from 'node:crypto';

/** What the holder of a mailed link is in a takedown. */
export const tokenRoles = ['confirm', 'claimant', 'uploader'] as const;
export type TokenRole = (typeof tokenRoles)[number];

function signature(secret: string, noticeId: string, role: TokenRole): string {
	return createHmac('sha256', secret).update(`takedown:${noticeId}:${role}`).digest('base64url');
}

/** Derived from the secret, so no link has to be stored and any mail can carry one. */
export function createToken(secret: string, noticeId: string, role: TokenRole): string {
	return `${noticeId}.${role}.${signature(secret, noticeId, role)}`;
}

export function readToken(secret: string, token: string) {
	const [noticeId, role, given] = token.split('.') as [string, TokenRole, string | undefined];
	if (!given || !tokenRoles.includes(role)) return undefined;
	const expected = Buffer.from(signature(secret, noticeId, role));
	const actual = Buffer.from(given);
	if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return undefined;
	return { noticeId, role };
}
