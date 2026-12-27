/**
 * A light show made of pieces, shapes and groups that move with the song. Every difficulty has its own. The format
 * is described in `docs/elements.md`. As in the file, what has its default is left out here, except in channels,
 * arrangements and motions, which are always complete.
 */
import type { EasingName } from './easings';

export type Triple = [number, number, number];

/** A metre large in every direction they have. */
export const pieceKinds = [
	'dot',
	'line',
	'bar',
	'plate',
	'floor',
	'triangle',
	'disc',
	'box',
	'sphere',
	'cylinder',
	'capsule',
	'arc',
	'corner'
] as const;

export const shapeKinds = [
	'neonBar',
	'searchlight',
	'ring',
	'splitRing',
	'hexagon',
	'neonTriangle',
	'star',
	'diamond',
	'cube',
	'helix',
	'wave',
	'arch',
	'chevrons',
	'equalizer',
	'laserFan',
	'panel',
	'crystals',
	'orb',
	'portal',
	'wings'
] as const;

export type PieceKind = (typeof pieceKinds)[number];
export type ShapeKind = (typeof shapeKinds)[number];
/** What the site has the shape of. */
export type BuiltInKind = PieceKind | ShapeKind;
export type ElementKind = BuiltInKind | 'uploaded' | 'stageObject';

export const elementKinds: readonly ElementKind[] = [
	...pieceKinds,
	...shapeKinds,
	'uploaded',
	'stageObject'
];

export const looks = ['light', 'lamp', 'solid', 'glass'] as const;
export const arrangementTypes = ['single', 'row', 'ring', 'fan'] as const;
export const mirrorTypes = ['none', 'same', 'swapped'] as const;
export const motionTypes = [
	'still',
	'spin',
	'sway',
	'float',
	'rings',
	'leftLasers',
	'rightLasers'
] as const;
export const axes = ['x', 'y', 'z'] as const;
export const effectTypes = ['steady', 'pulse', 'breathe', 'chase', 'sweep', 'flow'] as const;
export const namedColors = ['left', 'right', 'white', 'leftBoost', 'rightBoost'] as const;
export const memberOrders = ['listed', 'middle', 'distance', 'random'] as const;
export const findPlaces = ['whole', 'start', 'end', 'anywhere'] as const;

export type Look = (typeof looks)[number];
export type ArrangementType = (typeof arrangementTypes)[number];
export type MirrorType = (typeof mirrorTypes)[number];
export type MotionType = (typeof motionTypes)[number];
export type AxisName = (typeof axes)[number];
export type EffectType = (typeof effectTypes)[number];
export type MemberOrder = (typeof memberOrders)[number];
export type FindPlace = (typeof findPlaces)[number];

/** How the copies of an element stand. Fields a type does not use are kept all the same. */
export interface Arrangement {
	type: ArrangementType;
	count: number;
	/** From one copy of a row to the next, in metres. */
	spacing: Triple;
	/** Degrees each copy of a row is turned further around z than the one before. */
	twist: number;
	/** Of a ring, in metres. */
	radius: number;
	/** What a ring or a fan covers. */
	degrees: number;
}

export interface Motion {
	type: MotionType;
	axis: AxisName;
	/** Turns or swings in a beat. */
	speed: number;
	/** Degrees of a sway, or metres of a float. */
	amount: number;
	/** Whether each copy moves around its own middle instead of all of them around the element's. */
	each: boolean;
}

/** What a channel gets its brightness from: always on, a basic light event type, or a light group. */
export type LightDriver = 'always' | { event: number } | { group: number };

export interface Channel {
	light: LightDriver;
	/** `light` takes the colour of the light it follows. A colour of its own is written like `#ff2d8e`. */
	color: string;
	brightness: number;
	/** What is left of the brightness while the light is off. */
	rest: number;
	effect: EffectType;
	/** Runs of the effect in a beat. */
	speed: number;
	/** Where in its run the effect starts, from 0 to 1. */
	offset: number;
}

/** How the way to a point goes, and whether it curves through the points around. */
type Way = [] | [EasingName] | ['spline'] | [EasingName, 'spline'];
/** Beats since the cue began, and the value then. */
export type TriplePoint = [number, number, number, number, ...Way];
export type NumberPoint = [number, number, ...Way];
export type ColorPoint = [number, string | string[], ...Way];
export type AnyPath = TriplePoint[] | NumberPoint[] | ColorPoint[];

export interface NamedPath {
	path: string;
}

export type TripleValue = Triple | TriplePoint[] | NamedPath;
export type NumberValue = number | NumberPoint[] | NamedPath;
/** A list of colours has one for each channel. */
export type ColorValue = string | string[] | ColorPoint[] | NamedPath;

/** What cues can change. */
export interface CueTargets {
	position: TripleValue;
	rotation: TripleValue;
	scale: TripleValue;
	brightness: NumberValue;
	glow: NumberValue;
	color: ColorValue;
	/** The next four are the arrangement's. */
	spacing: TripleValue;
	twist: NumberValue;
	radius: NumberValue;
	degrees: NumberValue;
}

export interface CueTiming {
	beat: number;
	/** Beats until the value is reached, or the length of one run of a path. */
	duration?: number;
	easing?: EasingName;
	/** How many more times it runs. */
	repeat?: number;
}

/** From its beat on, the element or group does this. What a cue leaves out stays as it is. */
export interface Cue extends CueTiming, Partial<CueTargets> {
	/** Beats from copy to copy or from member to member. Below 0 the last one goes first. */
	delay?: number;
	/** Turns the shortest way from one rotation to the next. */
	turn?: 'short';
	/** Sets the value of every member of a group itself. */
	each?: true;
}

/** A brightness of 0 leaves only the player's platform of the stage. */
export interface StageTargets {
	brightness: NumberValue;
	fogDensity: NumberValue;
	fogOffset: NumberValue;
	fogFloor: NumberValue;
	fogHeight: NumberValue;
}

export type StageCue = CueTiming & Partial<StageTargets>;

interface Placed {
	/** Once among all elements and groups. */
	id: string;
	/** In metres as the player sees them: x to the right, y up from the floor, notes come from negative z. */
	position?: Triple;
	/** Degrees, applied around z first, then x, then y. */
	rotation?: Triple;
	scale?: Triple;
	/** At 0 it is not there at all. */
	brightness?: number;
	glow?: number;
	/** In the order of their beats. */
	cues?: Cue[];
}

export interface LightElement extends Placed {
	kind: ElementKind;
	/** Of a piece; `light` if it is missing. */
	look?: Look;
	/** Replaces the colours of the channels: one for all, or a list with one for each. */
	color?: string | string[];
	channels?: Channel[];
	arrangement?: Arrangement;
	/** Shows the element again on the other side of the lane, with left and right swapped if wanted. */
	mirror?: MirrorType;
	motion?: Motion;
	/** The id of an uploaded shape. */
	shape?: string;
	/** The path of a stage object in the game, `*` in it stands for any number. */
	find?: string;
	/** Where in the path that has to be; `whole` if it is missing. */
	where?: FindPlace;
	/** Copies of a stage object, which then stand for it instead of the original. */
	duplicates?: number;
	/** Whether colour and brightness are those of the stage object's lamps. */
	relit?: true;
}

/** A member that is only in the group between two beats. */
export interface TimedMember {
	id: string;
	from?: number;
	to?: number;
}

export type Member = string | TimedMember;

export interface ElementGroup extends Placed {
	members: Member[];
	/** The point it turns and grows around. */
	pivot?: Triple;
	/** Replaces that of the members. */
	color?: string;
	motion?: Motion;
	/** In which order a delay goes through the members; `listed` if it is missing. */
	order?: MemberOrder;
	seed?: number;
}

export type Thing = LightElement | ElementGroup;

/** Everything a difficulty adds to its stage. A group only holds what stands above it. */
export interface ElementShow {
	elements: LightElement[];
	groups: ElementGroup[];
	paths: Record<string, AnyPath>;
	stage: StageCue[];
}

export const elementsVersion = 1;

/** Against files that are made to be too much, not against large shows. See `docs/elements.md`. */
export const showLimits = {
	/** Of one file. */
	bytes: 64_000_000,
	/** Of all shows of a level together, those that several difficulties share counted once. */
	levelBytes: 128_000_000,
	/** Of all elements together, mirrored ones and duplicates included. */
	copies: 100_000,
	/** Times that something is in a group, directly or through others. */
	memberships: 1_000_000,
	idLength: 100,
	group: 255,
	seed: 2 ** 32 - 1
} as const;

export const tripleTargets = ['position', 'rotation', 'scale', 'spacing'] as const;
export const numberTargets = ['brightness', 'glow', 'twist', 'radius', 'degrees'] as const;
export const stageTargets = [
	'brightness',
	'fogDensity',
	'fogOffset',
	'fogFloor',
	'fogHeight'
] as const satisfies (keyof StageTargets)[];

export const cueTargetNames = [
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

/** What only elements with copies have. */
export const arrangementTargets: readonly (keyof CueTargets)[] = [
	'spacing',
	'twist',
	'radius',
	'degrees'
];

/** The basic event types that light lamps. */
export const lightEventTypes = [0, 1, 2, 3, 4];

export const emptyShow: ElementShow = { elements: [], groups: [], paths: {}, stage: [] };

export function isEmptyShow({ elements, groups, stage }: ElementShow): boolean {
	return elements.length === 0 && groups.length === 0 && stage.length === 0;
}

export function isGroup(thing: Thing): thing is ElementGroup {
	return 'members' in thing;
}

export function isPiece(kind: ElementKind): kind is PieceKind {
	return (pieceKinds as readonly string[]).includes(kind);
}

export function isBuiltIn(kind: ElementKind): kind is BuiltInKind {
	return kind !== 'uploaded' && kind !== 'stageObject';
}

export function memberId(member: Member): string {
	if (typeof member === 'string') {
		return member;
	}
	return member.id;
}

export function copiesOnOneSide({ kind, arrangement, duplicates = 1 }: LightElement): number {
	if (kind === 'stageObject') {
		return duplicates;
	}
	if (arrangement === undefined || arrangement.type === 'single') {
		return 1;
	}
	return arrangement.count;
}

export function copyCount(element: LightElement): number {
	const count = copiesOnOneSide(element);
	if (element.mirror === 'same' || element.mirror === 'swapped') {
		return count * 2;
	}
	return count;
}

export function isNamedPath(value: unknown): value is NamedPath {
	return typeof value === 'object' && value !== null && 'path' in value;
}

/** Whether a cue goes along points instead of to one value. */
export function isPath(value: CueTargets[keyof CueTargets]): value is AnyPath | NamedPath {
	return isNamedPath(value) || (Array.isArray(value) && Array.isArray(value[0]));
}

/** The points of a path, wherever they are kept. */
export function pointsOf(value: AnyPath | NamedPath, paths: ElementShow['paths']): AnyPath {
	if (isNamedPath(value)) {
		return paths[value.path];
	}
	return value;
}
