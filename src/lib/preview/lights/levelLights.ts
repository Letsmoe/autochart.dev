/** The stage's lights as the level's events set them. */
import type { TempoMap } from '#lib/level/index.ts';
import type { LampColor, LampShow } from './lampShow';
import type { LightShow } from './lightShow';
import { usualRingMotion, type RingDistances } from './motion';
import { black, mixedRgb, scaledRgb, type Rgb } from './rgb';
import type { Axis, ColorName, Side, StageLights } from './stageLights';
import {
	EventMotions,
	type LampMove,
	type LaserMotion,
	type PendulumMotion,
	type RingSet,
	type SpinMotion,
	type StageMotions,
	type SwayMotion
} from './stageMotions';

const lampColorNames: ColorName[] = ['left', 'right', 'white'];

class LevelMotions implements StageMotions {
	private readonly motions: EventMotions;

	constructor(
		show: LightShow,
		private lamps: LampShow,
		private tempo: TempoMap,
		private clock: { seconds: number }
	) {
		this.motions = new EventMotions((type) => show.motionEvents(type));
	}

	ringAngle(set: RingSet, ring: number): number {
		return this.motions.ringAngle(set, ring, this.clock.seconds);
	}

	ringStep(set: RingSet): number {
		return this.motions.ringStep(set, this.clock.seconds);
	}

	laserAngle(laser: LaserMotion): number {
		return this.motions.laserAngle(laser, this.clock.seconds);
	}

	spinAngle(spin: SpinMotion): number {
		return this.motions.spinAngle(spin, this.clock.seconds);
	}

	swayShare(sway: SwayMotion): number {
		return this.motions.swayShare(sway, this.clock.seconds);
	}

	pendulumAngle(pendulum: PendulumMotion): number {
		return this.motions.pendulumAngle(pendulum, this.clock.seconds);
	}

	lampTurn(group: number, lamp: number, axis: Axis): number | undefined {
		return this.lamps.turn(group, lamp, axis, this.tempo.beat(this.clock.seconds));
	}

	lampMove(group: number, lamp: number, axis: Axis): LampMove | undefined {
		return this.lamps.move(group, lamp, axis, this.tempo.beat(this.clock.seconds));
	}
}

export class LevelLights implements StageLights {
	seconds = 0;
	readonly motions: StageMotions;

	constructor(
		private show: LightShow,
		private lamps: LampShow,
		private tempo: TempoMap
	) {
		this.motions = new LevelMotions(show, lamps, tempo, this);
	}

	event(type: number): Rgb {
		return this.show.light(type, this.seconds);
	}

	color(name: ColorName): Rgb {
		return this.show.color(name, this.seconds);
	}

	ringAngle(ring: number, motion = usualRingMotion): number {
		return this.show.ringAngle(ring, motion, this.seconds);
	}

	ringDistance(distances: RingDistances, motion = usualRingMotion): number {
		return this.show.ringDistance(distances, motion, this.seconds);
	}

	laserAngle(side: Side, laser: number): number {
		return this.show.laserAngle(side, laser, this.seconds);
	}

	lamp(group: number, lamp: number): Rgb {
		const state = this.lamps.color(group, lamp, this.tempo.beat(this.seconds));
		if (state === undefined) {
			return black;
		}
		const from = this.rgbOf(state.from);
		if (state.to === undefined) {
			return from;
		}
		return mixedRgb(from, this.rgbOf(state.to), state.share);
	}

	rotation(group: number, lamp: number, axis: Axis, start = 0): number {
		return this.lamps.rotation(group, lamp, axis, this.tempo.beat(this.seconds), start);
	}

	translation(group: number, lamp: number, axis: Axis, start = 0): number {
		return this.lamps.translation(group, lamp, axis, this.tempo.beat(this.seconds), start);
	}

	private rgbOf({ color, brightness }: LampColor): Rgb {
		const name = lampColorNames[color];
		if (name === undefined) {
			return black;
		}
		return scaledRgb(this.color(name), brightness);
	}
}
