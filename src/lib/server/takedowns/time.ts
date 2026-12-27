/** The only source of the current time in the takedown process, so tests can move it. */
export type Clock = () => Date;

const day = 86_400_000;

export function addHours(date: Date, hours: number): Date {
	return new Date(date.getTime() + hours * 3_600_000);
}

export function addDays(date: Date, days: number): Date {
	return new Date(date.getTime() + days * day);
}

export function addYears(date: Date, years: number): Date {
	const result = new Date(date);
	result.setUTCFullYear(result.getUTCFullYear() + years);
	return result;
}

function isBusinessDay(date: Date, holidays: string[]): boolean {
	const weekday = date.getUTCDay();
	if (weekday === 0 || weekday === 6) return false;
	return !holidays.includes(date.toISOString().slice(0, 10));
}

/** Counts from the day after `date` and keeps its time of day. Weekdays and holidays are those of UTC. */
export function addBusinessDays(date: Date, count: number, holidays: string[]): Date {
	let result = date;
	let remaining = count;
	while (remaining > 0) {
		result = addDays(result, 1);
		if (isBusinessDay(result, holidays)) remaining -= 1;
	}
	return result;
}
