/** The lessons in their order. */
import { arcsAndChainsLesson } from './arcsAndChainsLesson.ts';
import { bothHands } from './bothHands.ts';
import { breathingRoom } from './breathingRoom.ts';
import { fittingLights } from './fittingLights.ts';
import { flow } from './flow.ts';
import type { Lesson } from './lesson.ts';
import { oneVoice } from './oneVoice.ts';
import { onTheBeat } from './onTheBeat.ts';
import { wallsAndBombs } from './wallsAndBombs.ts';

export type { Lesson } from './lesson.ts';

export const lessons: Lesson[] = [
	onTheBeat,
	flow,
	bothHands,
	oneVoice,
	breathingRoom,
	wallsAndBombs,
	arcsAndChainsLesson,
	fittingLights
];
