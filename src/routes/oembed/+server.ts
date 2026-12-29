import { json } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';
import { publicJson, tooManyRequests } from '#lib/server/levels/publicApiResponse.ts';
import { findShareableLevel, levelIdOfAddress, oEmbedOf } from '#lib/server/levels/sharing.ts';
import type { RequestHandler } from './$types';

function refusal(status: number, message: string): Response {
	return json({ message }, { status });
}

export const GET: RequestHandler = async ({ locals, url }) => {
	const tooMany = tooManyRequests(locals.clientAddress);
	if (tooMany) return tooMany;
	const format = url.searchParams.get('format');
	if (format !== null && format !== 'json') return refusal(501, 'Only JSON is offered.');
	const { origin } = services().settings;
	const id = levelIdOfAddress(url.searchParams.get('url') || '', origin);
	if (!id) return refusal(404, 'There is no such level.');
	const level = await findShareableLevel(id);
	if (!level) return refusal(404, 'There is no such level.');
	return publicJson(oEmbedOf(level, origin, url.searchParams));
};
