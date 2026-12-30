/** What the checks of a play may find unusual, in words for a moderator. */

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
