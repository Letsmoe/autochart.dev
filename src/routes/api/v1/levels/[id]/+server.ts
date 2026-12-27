import { json } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';
import { findPublicLevel } from '#lib/server/levels/publicApi.ts';
import { publicJson, tooManyRequests } from '#lib/server/levels/publicApiResponse.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, params }) => {
	const refusal = tooManyRequests(locals.clientAddress);
	if (refusal) return refusal;
	const { surreal, settings } = services();
	const level = await findPublicLevel(surreal, params.id, settings.origin);
	if (!level) return json({ message: 'There is no such level.' }, { status: 404 });
	return publicJson(level);
};
