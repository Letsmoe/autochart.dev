/** Numbers and dates the way the site writes them. */
export function formatDuration(seconds: number): string {
	const minutes = Math.floor(seconds / 60);
	const rest = Math.round(seconds % 60);
	return `${minutes}:${String(rest).padStart(2, '0')}`;
}

export function formatDate(value: string): string {
	return new Intl.DateTimeFormat('en-GB', {
		dateStyle: 'medium',
		timeStyle: 'short',
		timeZone: 'UTC'
	}).format(new Date(value));
}

const ageUnits = [
	{ unit: 'year', seconds: 365 * 86_400 },
	{ unit: 'month', seconds: 30 * 86_400 },
	{ unit: 'day', seconds: 86_400 },
	{ unit: 'hour', seconds: 3600 },
	{ unit: 'minute', seconds: 60 }
] as const;

/** Like “3 days ago”, in the largest unit that fits. */
export function formatAge(value: string, now = Date.now()): string {
	const seconds = (now - new Date(value).getTime()) / 1000;
	const largest = ageUnits.find((candidate) => seconds >= candidate.seconds);
	if (largest === undefined) return 'just now';
	const count = Math.floor(seconds / largest.seconds);
	return new Intl.RelativeTimeFormat('en-GB', { numeric: 'auto' }).format(-count, largest.unit);
}

export function difficultyLabel(name: string): string {
	if (name === 'ExpertPlus') return 'Expert+';
	return name;
}
