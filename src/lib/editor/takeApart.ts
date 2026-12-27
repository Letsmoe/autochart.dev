/**
 * Takes an element apart into pieces that can be changed one by one. What moves or fades all of it goes to groups
 * around them, so that it goes on looking and moving as it did.
 */
import { inOrder } from '#lib/elements/choreographies.ts';
import { swappedColor } from '#lib/elements/colorWeights.ts';
import { fraction, pieceGlow, shapeGlow } from '#lib/elements/effects.ts';
import { hasDelays } from '#lib/elements/fields.ts';
import { isMoving } from '#lib/elements/groupNodes.ts';
import { channelsOf, plainArrangement, stillMotion } from '#lib/elements/kinds.ts';
import {
	arrangementTargets,
	copiesOnOneSide,
	copyCount,
	cueTargetNames,
	isBuiltIn,
	isGroup,
	isPiece,
	memberId,
	type Channel,
	type Cue,
	type CueTargets,
	type ElementGroup,
	type ElementShow,
	type LightElement,
	type Member,
	type ShapeKind,
	type Thing,
	type Triple
} from '#lib/elements/model.ts';
import { piecesOf, type PieceEnd, type ShapePiece } from '#lib/elements/shapePieces.ts';
import { acrossTheLane, givenCues } from '#lib/elements/showPlayer.ts';
import { stepDegrees } from '#lib/elements/tracks.ts';
import { changedColors } from '#lib/elements/values.ts';
import type { MakeId } from './showEditing';
import { restColors } from './shownValues';
import { mirrored, turnedPoint, withPlaces } from './thingChanges';

type Paths = ElementShow['paths'];
type CueTarget = keyof CueTargets;
/** What elements and groups have in common, without a name. */
type Placed = Omit<ElementGroup, 'id' | 'members' | 'color'>;

export interface TakenApart {
	show: ElementShow;
	/** Of the element or group that stands for the old element. */
	id: string;
	/** What is no longer as it was, as sentences for the mapper. */
	losses: string[];
}

/** Colours are blended as the screen shows them, but light adds up in linear numbers. */
const screenGamma = 2.4;
/** Light that nobody would see is left out. */
const faintest = 0.01;
const bodyColor = '#141826';

const placeTargets: CueTarget[] = ['position', 'rotation'];
const ownTargets: CueTarget[] = ['scale', 'brightness', 'glow'];

function rounded(value: number): number {
	return Number(value.toFixed(4)) + 0;
}

function roundedTriple(value: Triple): Triple {
	return value.map(rounded) as Triple;
}

/** The cues about some targets only, as one of the copies gets them. */
function cuesAbout(
	cues: readonly Cue[],
	targets: readonly CueTarget[],
	copy: number,
	count: number
): Cue[] {
	const others = cueTargetNames.filter((name) => !targets.includes(name));
	const chosen = cues.filter((cue) => targets.some((name) => cue[name] !== undefined));
	return inOrder(
		chosen.map((cue) => {
			const next = { ...cue };
			others.forEach((name) => delete next[name]);
			delete next.delay;
			next.beat += startsAfter(cue, copy, count);
			return next;
		})
	);
}

function startsAfter({ delay = 0 }: Cue, copy: number, count: number): number {
	if (delay < 0) {
		return -delay * (count - 1 - copy);
	}
	return delay * copy;
}

/** Without what is not there or has its usual value. */
function tidied<Kind extends Placed>(thing: Kind): Kind {
	const next = { ...thing };
	if (next.cues?.length === 0) {
		delete next.cues;
	}
	if (next.motion?.type === 'still') {
		delete next.motion;
	}
	for (const name of ['position', 'rotation', 'scale', 'brightness', 'glow'] as const) {
		if (next[name] === undefined) {
			delete next[name];
		}
	}
	return next;
}

/** One of the copies on the element's own side. */
interface Copy {
	index: number;
	count: number;
}

/** Where a copy stands in the arrangement before the first cue. */
function arrangedPlace(element: LightElement, { index, count }: Copy): Placed {
	const { type, spacing, twist, radius, degrees } = element.arrangement || plainArrangement;
	if (type === 'row') {
		const [x, y, z] = spacing;
		const position: Triple = [x * (index - (count - 1) / 2), y * index, z * index];
		return { position: roundedTriple(position), rotation: [0, 0, rounded(twist * index)] };
	}
	const step = stepDegrees(degrees, count);
	if (type === 'ring') {
		const place = turnedPoint([0, radius, 0], [0, 0, 0], step * index);
		return { position: roundedTriple(place), rotation: [0, 0, rounded(step * index)] };
	}
	if (type === 'fan') {
		return { rotation: [0, 0, rounded(step * ((count - 1) / 2 - index))] };
	}
	return {};
}

function isSpread({ arrangement = plainArrangement }: LightElement): boolean {
	return arrangement.type !== 'single';
}

/** Place, movement and light of one copy, inside of the arrangement if there is one. */
function copyValues(element: LightElement, copy: Copy): Placed {
	const { position, rotation, scale, brightness, glow, cues = [], motion = stillMotion } = element;
	if (!isSpread(element)) {
		const targets = [...placeTargets, ...ownTargets];
		const own = cuesAbout(cues, targets, copy.index, copy.count);
		return tidied({ position, rotation, scale, brightness, glow, motion, cues: own });
	}
	const own = cuesAbout(cues, ownTargets, copy.index, copy.count);
	const values: Placed = {
		...arrangedPlace(element, copy),
		scale,
		brightness,
		glow,
		cues: own
	};
	if (motion.each) {
		values.motion = motion;
	}
	return tidied(values);
}

/** Place and movement of the whole arrangement. */
function spreadValues(element: LightElement, copy: Copy): Placed {
	const { position, rotation, cues = [], motion = stillMotion } = element;
	const own = cuesAbout(cues, placeTargets, copy.index, copy.count);
	const values: Placed = { position, rotation, cues: own };
	if (!motion.each) {
		values.motion = motion;
	}
	return tidied(values);
}

/** Copies whose place changes one after the other each need a place of their own; others share one. */
function batchesOf(element: LightElement, copies: Copy[]): Copy[][] {
	const moving = (element.cues || []).filter((cue) =>
		placeTargets.some((name) => cue[name] !== undefined)
	);
	if (hasDelays(moving)) {
		return copies.map((copy) => [copy]);
	}
	return [copies];
}

/** Every copy of an effect that goes from copy to copy has its own moment. */
function channelOfCopy(channel: Channel, { index, count }: Copy): Channel {
	if (channel.effect !== 'chase') {
		return channel;
	}
	return { ...channel, offset: rounded(fraction(channel.offset - index / count)) };
}

/** One of the channels of the old element, and how much of it is seen at an end of a piece. */
interface Source {
	channel: number;
	weight: number;
	phase: number;
}

function sourcesOf({ paint, phase }: PieceEnd): Source[] {
	return paint
		.map((weight, channel): Source => ({ channel, weight, phase }))
		.filter(({ weight }) => weight > faintest);
}

/** The lower and the upper light of pieces that together shine like both ends. */
function sourcePairs([low, high]: ShapePiece['ends']): [Source, Source][] {
	const [lower, upper] = [sourcesOf(low), sourcesOf(high)];
	const count = Math.max(lower.length, upper.length);
	return Array.from({ length: count }, (_, index): [Source, Source] => {
		const first = lower[index] || { ...upper[index], weight: 0, phase: low.phase };
		const second = upper[index] || { ...lower[index], weight: 0, phase: high.phase };
		return [first, second];
	});
}

/** The effects that run along a shape, as the ones closest to them for a point of it. */
function effectAt(channel: Channel, phase: number): Pick<Channel, 'effect' | 'offset'> {
	const { effect, offset } = channel;
	if (effect === 'sweep') {
		return { effect: 'pulse', offset: rounded(fraction(offset - phase)) };
	}
	if (effect === 'flow') {
		return { effect: 'breathe', offset: rounded(fraction(offset - phase + 0.5)) };
	}
	return { effect, offset };
}

function runsAlong({ effect }: Channel): boolean {
	return effect === 'sweep' || effect === 'flow';
}

function channelFrom(channels: Channel[], { channel, weight, phase }: Source, glow: number) {
	const source = channels[channel];
	const share = ((weight * glow) / pieceGlow) ** (1 / screenGamma);
	return {
		...source,
		...effectAt(source, phase),
		brightness: rounded(source.brightness * share)
	};
}

function onlyDifferent(channels: Channel[]): Channel[] {
	const [first, second] = channels;
	if (JSON.stringify(first) === JSON.stringify(second)) {
		return [first];
	}
	return channels;
}

/** The colours that a piece has of those of the old element. */
function pickedColors(
	cues: Cue[],
	pair: [Source, Source],
	channels: Channel[],
	paths: Paths
): Cue[] {
	const pick = (color: string | string[]) => {
		if (!Array.isArray(color)) {
			return color;
		}
		const colors = pair.map(({ channel }) => color[channel]);
		if (channels.length === 1 || colors[0] === colors[1]) {
			return colors[0];
		}
		return colors;
	};
	return cues.map((cue) => ({
		...cue,
		color: changedColors(cue.color as CueTargets['color'], paths, pick)
	}));
}

/** Everything that comes out of one element. */
class Pieces {
	readonly elements: LightElement[] = [];
	readonly groups: ElementGroup[] = [];
	private readonly channels: Channel[];

	constructor(
		private readonly element: LightElement,
		private readonly paths: Paths,
		private readonly makeId: MakeId
	) {
		const colors = restColors(element);
		this.channels = channelsOf(element).map((channel, index) => ({
			...channel,
			color: colors[index]
		}));
	}

	/** Returns the ids of what stands for all copies on one side. */
	addSide(): string[] {
		const count = copiesOnOneSide(this.element);
		const copies = Array.from({ length: count }, (_, index): Copy => ({ index, count }));
		if (!isSpread(this.element)) {
			return copies.map((copy) => this.addCopy(copy));
		}
		return batchesOf(this.element, copies).map((batch) => {
			const members = batch.map((copy) => this.addCopy(copy));
			return this.addGroup(members, spreadValues(this.element, batch[0]));
		});
	}

	addGroup(members: string[], values: Placed = {}): string {
		const id = this.makeId();
		this.groups.push({ id, members, ...values });
		return id;
	}

	private addCopy(copy: Copy): string {
		const { element } = this;
		const values = copyValues(element, copy);
		const colorCues = cuesAbout(element.cues || [], ['color'], copy.index, copy.count);
		if (isPiece(element.kind)) {
			return this.addWhole(copy, values, colorCues);
		}
		const channels = this.channels.map((channel) => channelOfCopy(channel, copy));
		const pieces = piecesOf(element.kind as ShapeKind, channels.some(runsAlong));
		const members = pieces.flatMap((piece) => this.addPiece(piece, channels, colorCues));
		return this.addGroup(members, values);
	}

	private addWhole(copy: Copy, values: Placed, colorCues: Cue[]): string {
		const { kind, look, color, channels } = this.element;
		const id = this.makeId();
		const next: LightElement = { id, kind, ...values };
		if (look !== undefined) {
			next.look = look;
		}
		if (color !== undefined) {
			next.color = color;
		}
		if (channels !== undefined) {
			next.channels = channels.map((channel) => channelOfCopy(channel, copy));
		}
		if (colorCues.length > 0) {
			next.cues = inOrder([...(values.cues || []), ...colorCues]);
		}
		this.elements.push(next);
		return id;
	}

	/** A piece for each part of the light, as colours of more than two channels do not fit into one. */
	private addPiece(piece: ShapePiece, channels: Channel[], colorCues: Cue[]): string[] {
		const place = {
			kind: piece.kind,
			position: roundedTriple(piece.position),
			rotation: roundedTriple(piece.rotation),
			scale: roundedTriple(piece.scale)
		};
		if (piece.part === 'body') {
			return [this.addElement({ ...place, look: 'solid', color: bodyColor })];
		}
		return sourcePairs(piece.ends).map((pair) => {
			if (piece.part === 'core') {
				const white = pair.map((source) => ({
					...channelFrom(channels, source, 1),
					color: 'white'
				}));
				return this.addElement({ ...place, channels: onlyDifferent(white) });
			}
			const own = onlyDifferent(pair.map((source) => channelFrom(channels, source, shapeGlow)));
			const lit: Omit<LightElement, 'id'> = { ...place, channels: own };
			if (colorCues.length > 0) {
				lit.cues = pickedColors(colorCues, pair, own, this.paths);
			}
			return this.addElement(lit);
		});
	}

	private addElement(values: Omit<LightElement, 'id'>): string {
		const id = this.makeId();
		this.elements.push({ id, ...values });
		return id;
	}
}

function swappedCue(cue: Cue, paths: Paths): Cue {
	if (cue.color === undefined) {
		return cue;
	}
	return { ...cue, color: changedColors(cue.color, paths, swappedColors) };
}

function swappedColors(color: string | string[]): string | string[] {
	if (Array.isArray(color)) {
		return color.map(swappedColor);
	}
	return swappedColor(color);
}

/** With the colours and lights of the other side of the lane. */
function swapped(element: LightElement, paths: Paths): LightElement {
	const next = { ...element };
	if (next.color !== undefined) {
		next.color = swappedColors(next.color);
	}
	if (next.channels !== undefined) {
		next.channels = next.channels.map((channel) => ({
			...channel,
			color: swappedColor(channel.color),
			light: acrossTheLane(channel.light)
		}));
	}
	if (next.cues !== undefined) {
		next.cues = next.cues.map((cue) => swappedCue(cue, paths));
	}
	return next;
}

/** On the other side of the lane. The pieces themselves are turned over as well, as not all are the same both ways. */
function acrossLane<Kind extends Thing>(thing: Kind, isSwapped: boolean, paths: Paths): Kind {
	const moved = mirrored(thing, paths);
	if (isGroup(moved)) {
		// All of these turn around the middle
		delete moved.pivot;
		return moved as Kind;
	}
	const flipped = withPlaces(moved, 'scale', paths, ([x, y, z]) => [-x, y, z]) as LightElement;
	if (!isSwapped) {
		return flipped as Kind;
	}
	return swapped(flipped, paths) as Kind;
}

function lossesOf(element: LightElement, show: ElementShow): string[] {
	const { cues = [], motion = stillMotion } = element;
	const losses: string[] = [];
	const [isMany, isMirrored] = [
		copiesOnOneSide(element) > 1,
		copyCount(element) > copiesOnOneSide(element)
	];
	if (cues.some((cue) => arrangementTargets.some((name) => cue[name] !== undefined))) {
		losses.push('Its copies no longer change how they are spread.');
	}
	const isInTurn = motion.each && isMoving(motion) && motion.type !== 'spin';
	if (isMany && isInTurn) {
		losses.push('Its copies all move at the same time.');
	}
	if (isMany && channelsOf(element).some(({ light }) => light !== 'always')) {
		losses.push('Its copies all follow the first lamp where a light has several.');
	}
	if (isMirrored && givenCues(show).has(element.id)) {
		losses.push('What its groups do to each member is no longer mirrored.');
	}
	return losses;
}

/** Ready-made shapes, and pieces that have copies. */
export function canBeTakenApart(thing: Thing): thing is LightElement {
	if (isGroup(thing) || !isBuiltIn(thing.kind)) {
		return false;
	}
	return !isPiece(thing.kind) || copyCount(thing) > 1;
}

function withMember(group: ElementGroup, old: string, next: string): ElementGroup {
	if (!group.members.some((member) => memberId(member) === old)) {
		return group;
	}
	const members = group.members.map((member): Member => {
		if (memberId(member) !== old) {
			return member;
		}
		if (typeof member === 'string') {
			return next;
		}
		return { ...member, id: next };
	});
	return { ...group, members };
}

/** Undefined for something that cannot be taken apart. */
export function takenApart(show: ElementShow, id: string, makeId: MakeId): TakenApart | undefined {
	const element = show.elements.find((one) => one.id === id);
	if (element === undefined || !canBeTakenApart(element)) {
		return undefined;
	}
	const pieces = new Pieces(element, show.paths, makeId);
	const sides = pieces.addSide();
	if (copyCount(element) > copiesOnOneSide(element)) {
		const across = new Pieces(element, show.paths, makeId);
		sides.push(...across.addSide());
		const isSwapped = element.mirror === 'swapped';
		pieces.elements.push(...across.elements.map((one) => acrossLane(one, isSwapped, show.paths)));
		pieces.groups.push(...across.groups.map((one) => acrossLane(one, isSwapped, show.paths)));
	}
	let [top] = sides;
	if (sides.length > 1) {
		top = pieces.addGroup(sides);
	}
	const elements = show.elements.flatMap((one) => {
		if (one === element) {
			return pieces.elements;
		}
		return [one];
	});
	const around = show.groups.map((group) => withMember(group, id, top));
	return {
		show: { ...show, elements, groups: [...pieces.groups, ...around] },
		id: top,
		losses: lossesOf(element, show)
	};
}
