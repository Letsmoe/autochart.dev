import { services } from '#lib/server/app.ts';
import { publicJson, tooManyRequests } from '#lib/server/levels/publicApiResponse.ts';
import { listPublicSabers } from '#lib/server/sabers/publicSabers.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	const refusal = tooManyRequests(locals.clientAddress);
	if (refusal) return refusal;
	const { surreal, settings } = services();
	const { sabers, hasMore } = await listPublicSabers(
		surreal,
		url.searchParams,
		settings.origin,
		'shape'
	);
	return publicJson({ shapes: sabers, hasMore });
};
