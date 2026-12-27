/** The lights of a stage, less bright than the level's own. Everything still moves as before. */
import type { RingDistances, RingMotion } from './motion';
import { scaledRgb, type Rgb } from './rgb';
import type { Axis, ColorName, Side, StageLights } from './stageLights';
import type { StageMotions } from './stageMotions';

export class DimmedLights implements StageLights {
	constructor(
		private readonly lights: StageLights,
		private readonly brightness: number
	) {}

	get seconds(): number {
		return this.lights.seconds;
	}

	get motions(): StageMotions {
		return this.lights.motions;
	}

	event(type: number): Rgb {
		return scaledRgb(this.lights.event(type), this.brightness);
	}

	color(name: ColorName): Rgb {
		return scaledRgb(this.lights.color(name), this.brightness);
	}

	lamp(group: number, lamp: number): Rgb {
		return scaledRgb(this.lights.lamp(group, lamp), this.brightness);
	}

	ringAngle(ring: number, motion?: RingMotion): number {
		return this.lights.ringAngle(ring, motion);
	}

	ringDistance(distances: RingDistances, motion?: RingMotion): number {
		return this.lights.ringDistance(distances, motion);
	}

	laserAngle(side: Side, laser: number): number {
		return this.lights.laserAngle(side, laser);
	}

	rotation(group: number, lamp: number, axis: Axis, start?: number): number {
		return this.lights.rotation(group, lamp, axis, start);
	}

	translation(group: number, lamp: number, axis: Axis, start?: number): number {
		return this.lights.translation(group, lamp, axis, start);
	}
}
