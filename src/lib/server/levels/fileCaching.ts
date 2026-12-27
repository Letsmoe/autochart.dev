/**
 * The address holds the content's hash, so a file may be cached. Cloudflare's copy is purged when a
 * level stops being public, and expires after a day in case that fails. Without an API token to
 * purge, everything expires after a few minutes.
 */
export function cacheHeaders(canPurge: boolean): Record<string, string> {
	if (!canPurge) return { 'Cache-Control': 'public, max-age=300' };
	return {
		'Cache-Control': 'public, max-age=3600',
		'CDN-Cache-Control': 'public, max-age=86400'
	};
}
