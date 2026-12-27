/** What the checks of a play may find unusual, and the numbers they go by, in words for a moderator. */

export const playFlags = {
	oddCuts: 'Some cuts do not fit the movement of the sabers',
	exactTiming: 'Cuts are timed more evenly than people manage',
	exactCuts: 'Nearly every cut goes through the middle of its note',
	perfectSwings: 'Nearly every swing is rated full',
	fastSabers: 'The sabers move faster than people swing',
	smoothMovement: 'The movement is smoother than a tracked hand',
	wildMovement: 'The movement jumps',
	stillHead: 'The head does not move',
	resemblesOther: 'The movement nearly equals that of another play'
} as const;
export type PlayFlag = keyof typeof playFlags;

interface MeasureText {
	label: string;
	unit: string;
	/** From the stored value to the unit. */
	factor: number;
	digits: number;
}

export const measureTexts: Record<string, MeasureText> = {
	cutCount: { label: 'Cuts', unit: '', factor: 1, digits: 0 },
	oddCuts: { label: 'Cuts off the saber path', unit: '', factor: 1, digits: 0 },
	timingSpread: { label: 'Spread of the timing', unit: 'ms', factor: 1000, digits: 1 },
	meanCutDistance: { label: 'Mean distance from the middle', unit: 'mm', factor: 1000, digits: 1 },
	fullSwingShare: { label: 'Swings rated full', unit: '%', factor: 100, digits: 1 },
	meanBladeDistance: { label: 'Mean distance blade to cut', unit: 'mm', factor: 1000, digits: 1 },
	fastestTip: { label: 'Fastest saber tip', unit: 'm/s', factor: 1, digits: 1 },
	usualJerk: { label: 'Usual jerk', unit: 'm/s³', factor: 1, digits: 0 },
	headSpread: { label: 'Head movement', unit: 'mm', factor: 1000, digits: 1 }
};
