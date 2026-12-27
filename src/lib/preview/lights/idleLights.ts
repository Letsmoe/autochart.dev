/** Lights for levels without light events and for visitors who prefer little motion. */
import type { RingDistances } from './motion';
import { rgbOfCss, scaledRgb, type Rgb } from './rgb';
import type { ColorName, Side, StageLights } from './stageLights';
import type { ShowColors } from './lightShow';
import { IdleMotions } from './stageMotions';

const dim = 0.4;
const bright = 1.8;
const fadeSeconds = 0.35;
const ringTwistDegrees = 4;
const ringDegreesPerSecond = 8;
const laserSpreadDegrees = 50;
const laserDegreesPerSecond = 20;

export class IdleLights implements StageLights {
	seconds = 0;
	/** The moment of each hand's latest cut; the cuts light the stage. */
	latestCut: Record<Side, number> = { left: -Infinity, right: -Infinity };
	readonly motions: IdleMotions;

	constructor(
		private colors: ShowColors,
		/** Stays dim and still. */
		private calm: boolean
	) {
		this.motions = new IdleMotions(this, calm);
	}

	event(type: number): Rgb {
		const sides: Side[] = ['left', 'right'];
		return this.lit(sides[type % 2]);
	}

	color(name: ColorName): Rgb {
		const colors = {
			left: this.colors.environmentLeft,
			right: this.colors.environmentRight,
			white: this.colors.environmentWhite
		};
		return rgbOfCss(colors[name]);
	}

	ringAngle(ring: number): number {
		if (this.calm) {
			return ring * ringTwistDegrees;
		}
		return this.seconds * ringDegreesPerSecond + ring * ringTwistDegrees;
	}

	ringDistance({ start }: RingDistances): number {
		return start;
	}

	laserAngle(side: Side, laser: number): number {
		let direction = 1;
		if (side === 'right') {
			direction = -1;
		}
		if (this.calm) {
			return direction * laser * laserSpreadDegrees;
		}
		return direction * (laser * laserSpreadDegrees + this.seconds * laserDegreesPerSecond);
	}

	lamp(group: number): Rgb {
		return this.event(group);
	}

	rotation(_group: number, _lamp: number, _axis: number, start = 0): number {
		return start;
	}

	translation(_group: number, _lamp: number, _axis: number, start = 0): number {
		return start;
	}

	private lit(side: Side): Rgb {
		let brightness = dim;
		const elapsed = this.seconds - this.latestCut[side];
		if (!this.calm && elapsed >= 0) {
			brightness += (bright - dim) * Math.exp(-elapsed / fadeSeconds);
		}
		return scaledRgb(this.color(side), brightness);
	}
}
