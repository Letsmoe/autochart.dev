/** Content-Security-Policy comes from the SvelteKit configuration. */
export function applySecurityHeaders(headers: Headers, url: URL, hasSession: boolean) {
	headers.set('X-Content-Type-Options', 'nosniff');
	headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	headers.set('X-Frame-Options', 'DENY');
	headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
	if (url.protocol === 'https:') {
		headers.set('Strict-Transport-Security', 'max-age=31536000');
	}
	applyIsolationHeaders(headers, url);
	applyPageCacheHeaders(headers, hasSession);
}

/** The editor needs cross-origin isolation for WebAssembly threads. */
function applyIsolationHeaders(headers: Headers, url: URL) {
	const isEditor = url.pathname === '/editor' || url.pathname.startsWith('/editor/');
	if (!isEditor) return;
	headers.set('Cross-Origin-Opener-Policy', 'same-origin');
	headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
}

/** Whatever does not choose its own caching may be kept by nobody else, and not at all with a session. */
function applyPageCacheHeaders(headers: Headers, hasSession: boolean) {
	if (hasSession) {
		headers.set('Cache-Control', 'private, no-store');
		return;
	}
	if (headers.has('Cache-Control')) return;
	headers.set('Cache-Control', 'private, no-cache');
}
