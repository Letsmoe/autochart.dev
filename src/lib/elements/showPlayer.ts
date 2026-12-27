/**
 * A light show at any moment: where every copy of every element is and how it shines, before the flash limit.
 * Everything follows from the beat, so it can be asked for in any order; going on from the last beat is quickest.
 */
import { colorWidth, mixColor, type DrivenLight, type Palette } from './colorWeights';
import { copyLevel, isLively, runOf, shapeEffectNumber } from './effects';
import { Fields, hasDelays, splitCues, type GivenCues } from './fields';
import { GroupNodes, isMoving, moveMatrix, type GroupNode, type MotionMoment } from './groupNodes';
import { channelsOf, plainArrangement, stillMotion } from './kinds';
import {
	growMatrix,
	matrixArea,
	matrixNumbers,
	shiftMatrix,
	turnMatrix,
	unmoved,
	unmovedMatrix,
	writePlace,
	writeProduct,
	type Matrix
} from './matrices';
import { memberRanks } from './memberOrder';
import {
	copiesOnOneSide,
	copyCount,
	type Arrangement,
	type Channel,
	type ElementShow,
	type LightDriver,
	type LightElement,
	type Motion,
	type Thing
} from './model';
import { StagePlayer } from './stagePlayer';

/** What elements take from the level and its stage. */
export interface ShowLights {
	/** Of the level at this moment, boosted colours included. */
	palette: Palette;
	/** What a light shows, and the brightest of its three parts as its strength. */
	driven(light: LightDriver, copy: number): DrivenLight;
}

export interface ShowMoment extends MotionMoment {
	beatsPerMinute: number;
	lights: ShowLights;
}

/** Channels of the kind that has the most. */
export const mostChannels = 3;
/** Of a channel: red, green, blue, and the effect along the shape with where in its run it is. */
export const channelNumbers = 4;
export const lightNumbers = mostChannels * channelNumbers;
/** The number of an effect counts in steps of this, on top of the run, which is below 1. */
export const effectStep = 2;

const [leftLaserEvent, rightLaserEvent] = [2, 3];
const always: DrivenLight = { rgb: [1, 1, 1], strength: 1 };

interface ShownChannel {
	channel: Channel;
	light: LightDriver;
}

export function acrossTheLane(light: LightDriver): LightDriver {
	if (light === 'always' || 'group' in light) {
		return light;
	}
	if (light.event === leftLaserEvent) {
		return { event: rightLaserEvent };
	}
	if (light.event === rightLaserEvent) {
		return { event: leftLaserEvent };
	}
	return light;
}

function shownChannels(element: LightElement, isSwapped: boolean): ShownChannel[] {
	return channelsOf(element).map((channel) => {
		if (isSwapped) {
			return { channel, light: acrossTheLane(channel.light) };
		}
		return { channel, light: channel.light };
	});
}

/** What all copies of an element have in common. */
interface ElementPart {
	element: LightElement;
	arrangement: Arrangement;
	motion: Motion;
	/** On one side of the lane. */
	count: number;
}

/** One of the things that are drawn. */
interface Copy {
	part: ElementPart;
	index: number;
	isAcross: boolean;
	isSwapped: boolean;
	fields: Fields;
	node: GroupNode | undefined;
	channels: ShownChannel[];
	/** Whether its light changes without a cue. */
	isLively: boolean;
	/** Of the values that the last place and light were made from. */
	seenPlace: [number, number];
	seenLight: [number, number];
}

function newCopy(part: ElementPart, number: number, fields: Fields, node?: GroupNode): Copy {
	const isAcross = number >= part.count;
	const isSwapped = isAcross && part.element.mirror === 'swapped';
	const channels = shownChannels(part.element, isSwapped);
	return {
		part,
		index: number % part.count,
		isAcross,
		isSwapped,
		fields,
		node,
		channels,
		isLively: channels.some(({ channel }) => channel.light !== 'always' || isLively(channel)),
		seenPlace: [-1, -1],
		seenLight: [-1, -1]
	};
}

/** Every thing that groups give cues to, with these cues and the thing's rank. */
export function givenCues({ elements, groups }: ElementShow): Map<string, GivenCues[]> {
	const things = new Map<string, Thing>([...elements, ...groups].map((thing) => [thing.id, thing]));
	const all = new Map<string, GivenCues[]>();
	for (const group of groups) {
		const { given: cues } = splitCues(group.cues);
		if (cues.length === 0) {
			continue;
		}
		const { ranks, count } = memberRanks(group, things);
		ranks.forEach((rank, id) => {
			const list = all.get(id) || [];
			list.push({ cues, rank, count });
			all.set(id, list);
		});
	}
	return all;
}

/** The fields of every copy on one side, which are the same ones unless the element has cues with a delay. */
function copyFields(
	element: LightElement,
	given: GivenCues[],
	paths: ElementShow['paths']
): Fields[] {
	const count = copiesOnOneSide(element);
	if (!hasDelays(element.cues)) {
		return Array<Fields>(count).fill(new Fields(element, 0, given, paths));
	}
	return Array.from({ length: count }, (_, copy) => new Fields(element, copy, given, paths));
}

/** Where a copy stands among the others. Rows and fans are centred, but a row into the distance starts here. */
function arrange(
	matrix: Matrix,
	{ arrangement, count }: ElementPart,
	fields: Fields,
	index: number
) {
	const { type } = arrangement;
	if (type === 'row') {
		const [x, y, z] = fields.lane('spacing').now;
		shiftMatrix(matrix, x * (index - (count - 1) / 2), y * index, z * index);
		turnMatrix(matrix, 'z', fields.lane('twist').now[0] * index);
	}
	if (type === 'ring') {
		turnMatrix(matrix, 'z', fields.lane('degrees').now[0] * index);
		shiftMatrix(matrix, 0, fields.lane('radius').now[0], 0);
	}
	if (type === 'fan') {
		turnMatrix(matrix, 'z', fields.lane('degrees').now[0] * ((count - 1) / 2 - index));
	}
}

function mirrorMatrix(matrix: Matrix): void {
	for (let column = 0; column < matrixNumbers; column += 3) {
		matrix[column] = -matrix[column];
	}
}

function samePalette(first: Palette, second: Palette): boolean {
	return first.every((value, index) => value === second[index]);
}

export class ShowPlayer {
	readonly copies: Copy[];
	/** Of each copy, `matrixNumbers`; of one that is not shown, what it had before. */
	readonly matrices: Float64Array;
	/** See `matrixArea`; 0 for one that is as thin as a line or a point. */
	readonly areas: Float64Array;
	/** Of each copy, `lightNumbers`. */
	readonly lights: Float32Array;
	/** 0 for a copy that is not there. */
	readonly brightness: Float32Array;
	readonly glow: Float32Array;
	readonly stage: StagePlayer;
	/** What is chosen in the editor: its place, or that of the groups around it, is wanted while it is dark too. */
	placedIds: ReadonlySet<string> = new Set();
	private readonly nodes: GroupNodes;
	private readonly own = unmovedMatrix();
	private readonly mixed = new Float64Array(3);
	private readonly position = new Float64Array(3);
	private readonly triple = new Float64Array(3);
	private readonly drivenNow: { rgb: readonly number[]; strength: number } = { ...always };
	private palette: Palette = new Float64Array(0);
	private isCalm = false;

	constructor(readonly show: ElementShow) {
		const given = givenCues(show);
		this.nodes = new GroupNodes(show, given);
		this.copies = show.elements
			.filter(({ kind }) => kind !== 'stageObject')
			.flatMap((element) => this.copiesOf(element, given.get(element.id) || []));
		this.stage = new StagePlayer(show, (element) => ({
			fields: copyFields(element, given.get(element.id) || [], show.paths),
			node: this.nodes.nodeOf(element.id)
		}));
		const count = this.copies.length;
		this.matrices = new Float64Array(count * matrixNumbers);
		this.areas = new Float64Array(count);
		this.lights = new Float32Array(count * lightNumbers);
		this.brightness = new Float32Array(count);
		this.glow = new Float32Array(count);
	}

	at(moment: ShowMoment): void {
		const { palette } = moment.lights;
		const isRepainted = moment.isCalm !== this.isCalm || !samePalette(palette, this.palette);
		if (isRepainted) {
			this.palette = palette.slice();
			this.isCalm = moment.isCalm;
		}
		this.placedIds.forEach((id) => this.nodes.nodeOf(id));
		this.nodes.update(moment);
		for (let number = 0; number < this.copies.length; number++) {
			this.settle(number, moment, isRepainted);
		}
		this.stage.at(moment, palette);
	}

	private copiesOf(element: LightElement, given: GivenCues[]): Copy[] {
		const { arrangement = plainArrangement, motion = stillMotion } = element;
		const part = { element, arrangement, motion, count: copiesOnOneSide(element) };
		const fields = copyFields(element, given, this.show.paths);
		const node = this.nodes.nodeOf(element.id);
		return Array.from({ length: copyCount(element) }, (_, number) =>
			newCopy(part, number, fields[number % part.count], node)
		);
	}

	private settle(number: number, moment: ShowMoment, isRepainted: boolean): void {
		const copy = this.copies[number];
		const { fields, node } = copy;
		// Light fades in a calm view as well
		fields.light.update(moment.beat, false);
		let brightness = Math.max(0, fields.lane('brightness').first);
		if (node !== undefined) {
			brightness *= node.brightness;
		}
		this.brightness[number] = brightness;
		if (brightness === 0) {
			this.settleUnseen(number, copy, moment);
			return;
		}
		this.settlePlace(number, copy, moment);
		if (this.areas[number] === 0) {
			this.brightness[number] = 0;
			return;
		}
		this.settleLight(number, copy, moment, isRepainted);
	}

	private settleUnseen(number: number, copy: Copy, moment: ShowMoment): void {
		if (this.placedIds.has(copy.part.element.id)) {
			this.settlePlace(number, copy, moment);
		}
	}

	/** What the groups around an element or group make of its place; undefined for one in no group. */
	placeAround(id: string): Matrix | undefined {
		return this.nodes.nodeOf(id)?.world;
	}

	private settlePlace(number: number, copy: Copy, moment: ShowMoment): void {
		const { fields, node, part, seenPlace } = copy;
		fields.place.update(moment.beat, moment.isCalm);
		const around = node?.placeVersion || 0;
		const isStill = !isMoving(part.motion);
		if (isStill && seenPlace[0] === fields.place.version && seenPlace[1] === around) {
			return;
		}
		seenPlace[0] = fields.place.version;
		seenPlace[1] = around;
		this.writeOwn(copy, moment);
		let world = unmoved;
		if (node !== undefined) {
			({ world } = node);
		}
		writeProduct(world, this.own, this.matrices, number * matrixNumbers);
		this.areas[number] = matrixArea(this.matrices, number * matrixNumbers);
	}

	private writeOwn({ fields, part, index, isAcross }: Copy, moment: ShowMoment): void {
		const { motion, count, arrangement } = part;
		const { own } = this;
		const moves = isMoving(motion) && !moment.isCalm;
		writePlace(
			own,
			fields.lane('position').writeTriple(this.position),
			fields.lane('rotation').writeTriple(this.triple)
		);
		if (moves && !motion.each) {
			moveMatrix(own, motion, moment, 0, 0);
		}
		if (arrangement.type !== 'single') {
			arrange(own, part, fields, index);
		}
		if (moves && motion.each) {
			moveMatrix(own, motion, moment, index, index / count);
		}
		growMatrix(own, fields.lane('scale').writeTriple(this.triple));
		if (isAcross) {
			mirrorMatrix(own);
		}
	}

	private settleLight(number: number, copy: Copy, moment: ShowMoment, isRepainted: boolean): void {
		const { fields, node, seenLight, channels } = copy;
		const around = node?.lightVersion || 0;
		const isSame = seenLight[0] === fields.light.version && seenLight[1] === around;
		if (isSame && !isRepainted && !copy.isLively) {
			return;
		}
		seenLight[0] = fields.light.version;
		seenLight[1] = around;
		this.glow[number] = Math.max(0, fields.lane('glow').first);
		if (node !== undefined) {
			this.glow[number] *= node.glow;
		}
		for (let channel = 0; channel < channels.length; channel++) {
			this.paint(number, copy, channel, moment);
		}
		if (channels.length === 1) {
			const at = number * lightNumbers;
			for (let part = at; part < at + channelNumbers; part++) {
				this.lights[part + channelNumbers] = this.lights[part];
			}
		}
	}

	private paint(number: number, copy: Copy, channelNumber: number, moment: ShowMoment): void {
		const { fields, node, index, part, isSwapped } = copy;
		const { channel, light } = copy.channels[channelNumber];
		let { numbers: weights, nowAt: at } = fields.lane('color');
		at += channelNumber * colorWidth;
		if (node?.color !== undefined) {
			weights = node.color;
			at = 0;
		}
		const { mixed } = this;
		const driven = this.driven(channel, light, index, moment);
		mixColor(weights, at, this.palette, driven, isSwapped, mixed);
		let level = channel.brightness * this.brightness[number];
		let along = 0;
		if (!moment.isCalm) {
			const run = runOf(channel, moment.beat, moment.beatsPerMinute);
			level *= copyLevel(channel.effect, run, index / part.count);
			along = shapeEffectNumber(channel.effect) * effectStep + run;
		}
		const target = number * lightNumbers + channelNumber * channelNumbers;
		this.lights[target] = mixed[0] * level;
		this.lights[target + 1] = mixed[1] * level;
		this.lights[target + 2] = mixed[2] * level;
		this.lights[target + 3] = along;
	}

	/** How strongly the light a channel follows lets its colour shine. */
	private driven(
		{ rest }: Channel,
		light: LightDriver,
		copy: number,
		{ lights }: ShowMoment
	): DrivenLight {
		if (light === 'always') {
			return always;
		}
		const { rgb, strength } = lights.driven(light, copy);
		this.drivenNow.rgb = rgb;
		this.drivenNow.strength = rest + (1 - rest) * strength;
		return this.drivenNow;
	}
}
