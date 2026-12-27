/**
 * Headers for scripts and other assets, which are served without SvelteKit's hooks. Workers of the
 * cross-origin isolated editor only load when their script carries the embedder policy.
 * Pages get their headers in `hooks.server.ts`.
 *
 * @param {import('node:http').IncomingMessage} request
 * @param {import('node:http').ServerResponse} response
 */
export function addAssetHeaders(request, response) {
	const { pathname: path, searchParams } = new URL(request.url || '/', 'http://localhost');
	const isAsset = /^\/(_app|generation|@|src|node_modules)|\.[a-z0-9]+$/i.test(path);
	if (!isAsset || path.startsWith('/api/')) return;
	response.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
	response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
	response.setHeader('X-Content-Type-Options', 'nosniff');
	// The generator's files are asked for by the hash of their content, see `modelFiles.ts`
	if (path.startsWith('/generation/') && searchParams.has('v')) {
		response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
	}
}
