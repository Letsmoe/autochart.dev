import { services } from '#lib/server/app.ts';
import { listPublicLevels } from '#lib/server/levels/publicApi.ts';
import { publicJson, tooManyRequests } from '#lib/server/levels/publicApiResponse.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	const refusal = tooManyRequests(locals.clientAddress);
	if (refusal) return refusal;
	const { surreal, settings } = services();
	return publicJson(await listPublicLevels(surreal, url.searchParams, settings.origin));
};
