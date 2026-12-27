/** The lights of a stage with one of them shining and the others nearly out, to show which one it is. */
import type { LightDriver } from '#lib/elements/model.ts';
import { DimmedLights } from './dimmedLights';
import type { Rgb } from './rgb';
import type { StageLights } from './stageLights';

/** Those of a type of basic events, or of a light group. */
export type LightName = Exclude<LightDriver, 'always'>;

const othersBrightness = 0.08;
const shining: Rgb = [1.1, 1.1, 1.1];

export class HighlightedLights extends DimmedLights {
	constructor(
		lights: StageLights,
		private readonly highlighted: LightName
	) {
		super(lights, othersBrightness);
	}

	override event(type: number): Rgb {
		if ('event' in this.highlighted && this.highlighted.event === type) {
			return shining;
		}
		return super.event(type);
	}

	override lamp(group: number, lamp: number): Rgb {
		if ('group' in this.highlighted && this.highlighted.group === group) {
			return shining;
		}
		return super.lamp(group, lamp);
	}
}
