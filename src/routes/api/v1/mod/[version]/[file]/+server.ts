import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

function packageHeaders(published: Response): Headers {
	const headers = new Headers({
		'Content-Type': 'application/octet-stream',
		'X-Content-Type-Options': 'nosniff',
		'Cache-Control': 'public, max-age=3600'
	});
	// The mod shows its progress with it
	const bytes = published.headers.get('Content-Length');
	if (bytes) headers.set('Content-Length', bytes);
	return headers;
}

export const GET: RequestHandler = ({ params, locals }) =>
	answer(async () => {
		const { limits, modReleases } = services();
		if (!limits.modPackages.allow(locals.clientAddress)) {
			throw new RequestError(429, 'Too many downloads. Try again later.');
		}
		const published = await modReleases.package(params.version, params.file);
		return new Response(published.body, { headers: packageHeaders(published) });
	});
