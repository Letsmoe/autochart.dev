/** Takes out of an event what could tell who somebody is or open something that is not public. */

interface RawEvent {
	properties: Record<string, unknown>;
}

const titleProperties = ['title', '$title'];

/** `/(site)/levels/[id]` as `/levels/[id]`: which kind of page it is, without the ids and tokens in its address. */
export function pagePattern(routeId: string | null): string {
	if (routeId === null) {
		return '/unknown';
	}
	const parts = routeId.split('/').filter((part) => part !== '' && !/^\(.*\)$/.test(part));
	return `/${parts.join('/')}`;
}

/** Addresses keep only their site, and paths are left out. */
function cleanedValue(value: unknown): unknown {
	if (typeof value !== 'string') {
		return value;
	}
	if (value.startsWith('/')) {
		return undefined;
	}
	if (/^https?:/.test(value) && URL.canParse(value)) {
		return new URL(value).origin;
	}
	return value;
}

export function cleanedEvent<Event extends RawEvent>(
	event: Event | null,
	pattern: string,
	origin: string
): Event | null {
	if (event === null) {
		return null;
	}
	const kept = Object.entries(event.properties)
		.filter(([name]) => !titleProperties.includes(name))
		.map(([name, value]) => [name, cleanedValue(value)] as const)
		.filter(([, value]) => value !== undefined);
	const properties = {
		...Object.fromEntries(kept),
		$current_url: `${origin}${pattern}`,
		$pathname: pattern
	};
	return { ...event, properties };
}
