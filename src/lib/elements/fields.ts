/** All fields of an element's copy or of a group at the asked beat. */
import { plainArrangement, channelsOf } from './kinds';
import { Lane, type Source } from './lanes';
import {
	arrangementTargets,
	copiesOnOneSide,
	cueTargetNames,
	isGroup,
	type Cue,
	type ElementShow,
	type LightElement,
	type Thing
} from './model';
import { fieldOf, roomFor, trackOf, writeValue, type Field, type FieldName } from './tracks';

/** Cues from outside, which a group gives to each of its members. */
export interface GivenCues {
	cues: readonly Cue[];
	rank: number;
	count: number;
}

const usualValues: Partial<Record<FieldName, unknown>> = {
	position: [0, 0, 0],
	rotation: [0, 0, 0],
	scale: [1, 1, 1],
	brightness: 1,
	glow: 1
};
const placeNames: FieldName[] = ['position', 'rotation', 'scale', ...arrangementTargets];
const lightNames: FieldName[] = ['brightness', 'glow', 'color'];
const noCues: Cue[] = [];

/** What an element has before its first cue, as it would stand in a cue. */
export function elementRest(element: LightElement, name: FieldName): unknown {
	const { arrangement = plainArrangement } = element;
	if (name === 'spacing' || name === 'twist' || name === 'radius' || name === 'degrees') {
		return arrangement[name];
	}
	const own = (element as Partial<Record<FieldName, unknown>>)[name];
	if (own !== undefined) {
		return own;
	}
	if (name === 'color') {
		return channelsOf(element).map((channel) => channel.color);
	}
	return usualValues[name];
}

/** Undefined for what a group or a stage object says nothing about. */
function restOf(thing: Thing, name: FieldName): unknown {
	if (!isGroup(thing) && thing.kind !== 'stageObject') {
		return elementRest(thing, name);
	}
	const own = (thing as Partial<Record<FieldName, unknown>>)[name];
	if (own === undefined && isGroup(thing)) {
		return usualValues[name];
	}
	return own;
}

const ownCues = new WeakMap<readonly Cue[], { own: Cue[]; given: Cue[] }>();

/** Those for the group itself, and those for each of its members. Always the same lists for the same cues. */
export function splitCues(cues: readonly Cue[] = noCues): { own: Cue[]; given: Cue[] } {
	let split = ownCues.get(cues);
	if (split === undefined) {
		split = {
			own: cues.filter((cue) => cue.each !== true),
			given: cues.filter((cue) => cue.each === true)
		};
		ownCues.set(cues, split);
	}
	return split;
}

export function hasDelays(cues: readonly Cue[] = noCues): boolean {
	return cues.some((cue) => cue.delay !== undefined && cue.delay !== 0);
}

function channelCount(thing: Thing): number {
	if (isGroup(thing) || thing.kind === 'stageObject') {
		return 1;
	}
	return channelsOf(thing).length;
}

function copiesOf(thing: Thing): number {
	if (isGroup(thing)) {
		return 1;
	}
	return copiesOnOneSide(thing);
}

/** Those that change together, with a number that grows whenever one of them did. */
class LaneSet {
	version = 1;
	private readonly lanes: Lane[] = [];
	/** Holds the last beat, near the numbers of the lanes. */
	private readonly room = roomFor(1);
	private isCalm = false;

	constructor() {
		this.room.numbers[this.room.at] = NaN;
	}

	add(lane: Lane): void {
		if (lane.isChanging) {
			this.lanes.push(lane);
		}
	}

	get isChanging(): boolean {
		return this.lanes.length > 0;
	}

	update(beat: number, isCalm: boolean): void {
		const { numbers, at } = this.room;
		if (this.lanes.length === 0 || (beat === numbers[at] && isCalm === this.isCalm)) {
			return;
		}
		if (isCalm !== this.isCalm) {
			this.lanes.forEach((lane) => lane.forget());
		}
		numbers[at] = beat;
		this.isCalm = isCalm;
		let hasChanged = false;
		for (const lane of this.lanes) {
			hasChanged = lane.update(beat, isCalm) || hasChanged;
		}
		this.version += Number(hasChanged);
	}
}

export class Fields {
	readonly place = new LaneSet();
	readonly light = new LaneSet();
	private readonly lanes = {} as Record<FieldName, Lane>;

	/** `copy` is the place among the copies, which only matters if the element has cues with a delay. */
	constructor(
		private readonly thing: Thing,
		copy: number,
		given: GivenCues[],
		private readonly paths: ElementShow['paths']
	) {
		const { own } = splitCues(thing.cues);
		const all = [{ cues: own, rank: copy, count: copiesOf(thing) }, ...given];
		for (const name of cueTargetNames) {
			this.lanes[name] = this.laneOf(name, all);
		}
		placeNames.forEach((name) => this.place.add(this.lane(name)));
		lightNames.forEach((name) => this.light.add(this.lane(name)));
	}

	lane(name: FieldName): Lane {
		return this.lanes[name];
	}

	private laneOf(name: FieldName, all: GivenCues[]): Lane {
		const field = fieldOf(name, channelCount(this.thing), copiesOf(this.thing));
		const sources: Source[] = all.map(({ cues, rank, count }) => ({
			track: trackOf(cues, field, this.paths),
			rank,
			count
		}));
		const changing = sources.filter(({ track }) => track.steps.length > 0);
		return new Lane(field.width, this.restNumbers(field), changing);
	}

	private restNumbers(field: Field): Float64Array | undefined {
		const value = restOf(this.thing, field.name);
		if (value === undefined) {
			return undefined;
		}
		const numbers = new Float64Array(field.width);
		writeValue(field, numbers, 0, value);
		return numbers;
	}
}
