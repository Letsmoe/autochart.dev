/** Leads visitors back to where they were asked to sign in, through `?next=` in the address. */

/** Only paths on this site, so a link cannot send a visitor elsewhere after signing in. */
export function nextAddress(parameters: Pick<URLSearchParams, 'get'>): string {
	const next = parameters.get('next');
	if (!next || !/^\/(?![/\\])/.test(next)) return '/';
	return next;
}

/** The path with the `next` of these parameters handed on, if there is one. */
export function withNext(path: string, parameters: Pick<URLSearchParams, 'get'>): string {
	const next = nextAddress(parameters);
	if (next === '/') return path;
	return `${path}?next=${encodeURIComponent(next)}`;
}
