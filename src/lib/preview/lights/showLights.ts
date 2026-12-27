/** What light elements take from the level and its stage: colours, and the lights they follow. */
import { paletteOf, type DrivenLight, type Palette } from '#lib/elements/colorWeights.ts';
import { lampFor, type ColoredGroup, type StageLamp } from '#lib/elements/drivers.ts';
import type { LightDriver } from '#lib/elements/model.ts';
import type { ShowLights } from '#lib/elements/showPlayer.ts';
import type { LevelColors } from '../colors';
import type { StageInfo } from '../stages/catalog';
import { rgbOfCss } from './rgb';
import type { StageLights } from './stageLights';

/** More than any group of any stage has. */
const mostLamps = 1000;

function coloredGroups({ lighting, groups }: StageInfo): ColoredGroup[] {
	if (lighting === 'events') {
		return [];
	}
	return groups.filter((group) => group.colors);
}

/** The lights of one moment. Many elements follow the same lamp, which is looked up only once. */
export class MomentLights implements ShowLights {
	readonly palette: Palette;
	private readonly groups: ColoredGroup[];
	private readonly known = new Map<number, DrivenLight>();

	constructor(
		private readonly lights: StageLights,
		{ boostLeft, boostRight }: LevelColors,
		stage: StageInfo
	) {
		this.groups = coloredGroups(stage);
		this.palette = paletteOf([
			lights.color('left'),
			lights.color('right'),
			lights.color('white'),
			rgbOfCss(boostLeft),
			rgbOfCss(boostRight)
		]);
	}

	driven(light: LightDriver, copy: number): DrivenLight {
		if (light === 'always') {
			return { rgb: [1, 1, 1], strength: 1 };
		}
		const lamp = lampFor(light, copy, this.groups);
		let key = -1;
		if ('event' in lamp) {
			key -= lamp.event;
		} else {
			key = lamp.group * mostLamps + lamp.lamp;
		}
		let found = this.known.get(key);
		if (found === undefined) {
			found = this.lightOf(lamp);
			this.known.set(key, found);
		}
		return found;
	}

	private lightOf(lamp: StageLamp): DrivenLight {
		let rgb;
		if ('event' in lamp) {
			rgb = this.lights.event(lamp.event);
		} else {
			rgb = this.lights.lamp(lamp.group, lamp.lamp);
		}
		return { rgb, strength: Math.max(...rgb) };
	}
}
