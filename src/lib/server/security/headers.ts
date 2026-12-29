/** The one page other websites may frame. It must hold nothing that acts for a visitor. */
export function isFramable(url: URL): boolean {
	return /^\/embed\/levels\/[^/]+$/.test(url.pathname);
}

/** `frame-ancestors` comes from the SvelteKit configuration, which refuses every frame. */
function applyFramingHeaders(headers: Headers, url: URL) {
	if (!isFramable(url)) {
		headers.set('X-Frame-Options', 'DENY');
		return;
	}
	const policy = headers.get('Content-Security-Policy');
	if (!policy) return;
	const framable = policy.replace("frame-ancestors 'none'", 'frame-ancestors *');
	headers.set('Content-Security-Policy', framable);
}

/** Content-Security-Policy comes from the SvelteKit configuration. */
export function applySecurityHeaders(headers: Headers, url: URL, hasSession: boolean) {
	headers.set('X-Content-Type-Options', 'nosniff');
	headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	applyFramingHeaders(headers, url);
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
