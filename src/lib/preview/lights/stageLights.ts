/** What a stage model asks about its lights at the shown moment. */
import type { RingDistances, RingMotion } from './motion';
import type { Rgb } from './rgb';
import type { StageMotions } from './stageMotions';

export type Side = 'left' | 'right';
/** x is 0, y is 1, z is 2. */
export type Axis = 0 | 1 | 2;
export type ColorName = 'left' | 'right' | 'white';

export interface StageLights {
	seconds: number;
	/** Moves the parts of the measured stages, each by its own numbers. */
	readonly motions: StageMotions;
	/** The colour times brightness of the basic events of one type, such as 0 for the back lights. */
	event(type: number): Rgb;
	/** One of the stage's colours, with a change to the boost colours applied. */
	color(name: ColorName): Rgb;
	/** Degrees a ring has turned; the nearest ring is 0. */
	ringAngle(ring: number, motion?: RingMotion): number;
	/** The distance from one ring to the next. */
	ringDistance(distances: RingDistances, motion?: RingMotion): number;
	/** Degrees one of a side's lasers has turned. Lasers of the same number mirror each other. */
	laserAngle(side: Side, laser: number): number;
	/** The colour times brightness of one lamp of a light group. */
	lamp(group: number, lamp: number): Rgb;
	/** In degrees; `start` is where the lamp is before its first event. */
	rotation(group: number, lamp: number, axis: Axis, start?: number): number;
	/** Like `rotation`, in the stage's own units. */
	translation(group: number, lamp: number, axis: Axis, start?: number): number;
}
