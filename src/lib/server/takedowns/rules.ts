/** Deadlines and limits of the takedown process. All of them can be configured. */
export interface TakedownRules {
	/** How long a notice waits for the confirmation by mail. */
	confirmHours: number;
	/** How long an uploader can answer and the files are kept. At least six months (DSA art. 20). */
	counterWindowDays: number;
	/** A countered level returns at the start of this business day: 11 means after the 10th. */
	restoreBusinessDays: number;
	/** How long a report of a court action is acted on. */
	courtBusinessDays: number;
	strikeLimit: number;
	strikeDays: number;
	/** More levels than this from one sender or address within `holdDays` wait for the operator. */
	holdLevels: number;
	holdDays: number;
	/** How long notices are kept after their last step, and what moderators decided. */
	recordYears: number;
	/** How long a notice that nobody confirmed is kept. */
	unconfirmedDays: number;
	/** Days besides weekends that are no business days, as `YYYY-MM-DD`. */
	holidays: string[];
}

type Environment = Record<string, string | undefined>;

function wholeNumber(environment: Environment, name: string, fallback: number): number {
	const value = environment[name];
	if (!value) return fallback;
	const number = Number(value);
	if (!Number.isInteger(number) || number < 0) {
		throw new Error(`${name} has to be a whole number`);
	}
	return number;
}

export function readTakedownRules(environment: Environment): TakedownRules {
	const holidays = (environment.TAKEDOWN_HOLIDAYS || '').split(',');
	const rules = {
		confirmHours: wholeNumber(environment, 'TAKEDOWN_CONFIRM_HOURS', 48),
		counterWindowDays: wholeNumber(environment, 'TAKEDOWN_COUNTER_WINDOW_DAYS', 184),
		restoreBusinessDays: wholeNumber(environment, 'TAKEDOWN_RESTORE_BUSINESS_DAYS', 11),
		courtBusinessDays: wholeNumber(environment, 'TAKEDOWN_COURT_BUSINESS_DAYS', 14),
		strikeLimit: wholeNumber(environment, 'TAKEDOWN_STRIKE_LIMIT', 3),
		strikeDays: wholeNumber(environment, 'TAKEDOWN_STRIKE_DAYS', 365),
		holdLevels: wholeNumber(environment, 'TAKEDOWN_HOLD_LEVELS', 5),
		holdDays: wholeNumber(environment, 'TAKEDOWN_HOLD_DAYS', 30),
		recordYears: wholeNumber(environment, 'TAKEDOWN_RECORD_YEARS', 3),
		unconfirmedDays: wholeNumber(environment, 'TAKEDOWN_UNCONFIRMED_DAYS', 30),
		holidays: holidays.map((day) => day.trim()).filter(Boolean)
	};
	// 17 U.S.C. 512(g)(2)(C): not less than 10, nor more than 14 business days
	if (rules.restoreBusinessDays < 10 || rules.restoreBusinessDays > 14) {
		throw new Error('TAKEDOWN_RESTORE_BUSINESS_DAYS has to be between 10 and 14');
	}
	if (rules.recordYears * 365 < rules.strikeDays) {
		throw new Error('TAKEDOWN_RECORD_YEARS has to cover the time strikes count');
	}
	if (rules.unconfirmedDays * 24 < rules.confirmHours) {
		throw new Error('TAKEDOWN_UNCONFIRMED_DAYS has to cover the time for the confirmation');
	}
	return rules;
}
