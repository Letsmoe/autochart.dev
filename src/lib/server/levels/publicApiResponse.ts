import { json } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';

const cacheControl = 'public, max-age=60';

/** Refuses a client that asks too often. */
export function tooManyRequests(clientAddress: string): Response | undefined {
	if (services().limits.modApi.allow(clientAddress)) return undefined;
	const headers = { 'Retry-After': '60' };
	return json({ message: 'Too many requests.' }, { status: 429, headers });
}

export function publicJson(body: unknown): Response {
	return json(body, { headers: { 'Cache-Control': cacheControl } });
}
