/** How an element or a group looks at a moment, in the numbers and colours a mapper sees and changes. */
import { Fields, type GivenCues } from '#lib/elements/fields.ts';
import { channelsOf, plainArrangement } from '#lib/elements/kinds.ts';
import {
	isGroup,
	type Cue,
	type CueTargets,
	type ElementShow,
	type Thing,
	type Triple
} from '#lib/elements/model.ts';
import { givenCues } from '#lib/elements/showPlayer.ts';
import { lastColor } from '#lib/elements/values.ts';

export interface ShownValues {
	position: Triple;
	rotation: Triple;
	scale: Triple;
	spacing: Triple;
	twist: number;
	radius: number;
	degrees: number;
	brightness: number;
	glow: number;
	/** One for each channel. Empty for a group or a part of the stage that leaves colours as they are. */
	color: string[];
}

export type ShownName = keyof ShownValues;

const noCues: GivenCues[] = [];
const known = new WeakMap<ElementShow, Map<string, GivenCues[]>>();

/** What groups give to each of their members, for one of them. */
function givenTo(thing: Thing, show: ElementShow): GivenCues[] {
	let given = known.get(show);
	if (given === undefined) {
		given = givenCues(show);
		known.set(show, given);
	}
	return given.get(thing.id) || noCues;
}

/** The colours for each of a thing's channels, whether it says one for all or a list. */
export function colorList(thing: Thing, color: string | string[]): string[] {
	if (Array.isArray(color)) {
		return color;
	}
	if (isGroup(thing) || thing.kind === 'stageObject') {
		return [color];
	}
	return channelsOf(thing).map(() => color);
}

/** Before its first cue. */
export function restColors(thing: Thing): string[] {
	if (thing.color !== undefined) {
		return colorList(thing, thing.color);
	}
	if (isGroup(thing) || thing.kind === 'stageObject') {
		return [];
	}
	return channelsOf(thing).map(({ color }) => color);
}

/** A colour on its way to another has no name, so this is the one it goes to. */
function shownColors(thing: Thing, beat: number, show: ElementShow): string[] {
	const all = [thing.cues || [], ...givenTo(thing, show).map(({ cues }) => cues)];
	let latest: Cue | undefined;
	for (const cues of all) {
		const cue = cues.findLast((one) => one.beat <= beat && one.color !== undefined);
		if (cue !== undefined && (latest === undefined || cue.beat >= latest.beat)) {
			latest = cue;
		}
	}
	if (latest?.color === undefined) {
		return restColors(thing);
	}
	return colorList(thing, lastColor(latest.color, show.paths));
}

/** A lane knows the step between two copies. With a single one, that is the whole. */
function shownDegrees(thing: Thing, beat: number, show: ElementShow): number {
	if (isGroup(thing) || thing.arrangement === undefined) {
		return plainArrangement.degrees;
	}
	const single: Thing = { ...thing, arrangement: { ...thing.arrangement, type: 'single' } };
	const fields = new Fields(single, 0, givenTo(thing, show), show.paths);
	fields.place.update(beat, false);
	return fields.lane('degrees').now[0];
}

const usual: Pick<ShownValues, 'position' | 'rotation' | 'scale' | 'spacing'> &
	Pick<ShownValues, 'twist' | 'radius' | 'brightness' | 'glow'> = {
	position: [0, 0, 0],
	rotation: [0, 0, 0],
	scale: [1, 1, 1],
	spacing: plainArrangement.spacing,
	twist: plainArrangement.twist,
	radius: plainArrangement.radius,
	brightness: 1,
	glow: 1
};

/** How a thing, or its first copy, looks at a beat. What its groups make of it is left out. */
export function shownValues(thing: Thing, beat: number, show: ElementShow): ShownValues {
	const fields = new Fields(thing, 0, givenTo(thing, show), show.paths);
	fields.place.update(beat, false);
	fields.light.update(beat, false);
	const triple = (name: 'position' | 'rotation' | 'scale' | 'spacing'): Triple => {
		const lane = fields.lane(name);
		if (!lane.isSet) {
			return usual[name];
		}
		const [x, y, z] = lane.now;
		return [x, y, z];
	};
	const number = (name: 'twist' | 'radius' | 'brightness' | 'glow'): number => {
		const lane = fields.lane(name);
		if (!lane.isSet) {
			return usual[name];
		}
		return lane.now[0];
	};
	return {
		position: triple('position'),
		rotation: triple('rotation'),
		scale: triple('scale'),
		spacing: triple('spacing'),
		twist: number('twist'),
		radius: number('radius'),
		degrees: shownDegrees(thing, beat, show),
		brightness: number('brightness'),
		glow: number('glow'),
		color: shownColors(thing, beat, show)
	};
}

export const shownNames = [
	'position',
	'rotation',
	'scale',
	'spacing',
	'twist',
	'radius',
	'degrees',
	'brightness',
	'glow',
	'color'
] as const satisfies (keyof CueTargets)[];
