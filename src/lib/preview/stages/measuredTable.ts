/**
 * The measures of the game's stages: places, sizes, turns, light numbers and timings, no models or pictures.
 * Metres and degrees in the site's axes, where the notes come from negative z. Rows are plain numbers to stay small.
 */
import type {
	LaserMotion,
	PendulumMotion,
	RingSet,
	SpinMotion,
	SwayMotion
} from '../lights/stageMotions';
import type { Axis } from '../lights/stageLights';
import type { PlainShape } from './plainShapes';

export type Triple = [number, number, number];
export type Quadruple = [number, number, number, number];

export interface GroupTurn {
	kind: 'turn';
	group: number;
	element: number;
	axis: Axis;
	mirror?: 1;
}

export interface GroupMove {
	kind: 'move';
	group: number;
	element: number;
	axis: Axis;
	mirror?: 1;
	/** Where the lamp is at -1 and at 1. */
	limits: [number, number];
	/** What the spread over the lamps adds at -1 and at 1. */
	spread?: [number, number];
}

export type NodeMotion =
	| ({ kind: 'laser'; axis: Triple } & LaserMotion)
	| ({ kind: 'spin'; axis: Triple } & SpinMotion)
	| ({ kind: 'pendulum'; axis: Triple } & PendulumMotion)
	| ({ kind: 'sway'; from: Triple; to: Triple } & SwayMotion)
	| GroupTurn
	| GroupMove;

/** A part of the stage with a name of its own, or one that moves. */
export interface StageNode {
	path: string;
	/** The place of the node in the list that this one belongs to; -1 for none. */
	parent: number;
	at: Triple;
	turn?: Quadruple;
	/** Where the space is that the node moves in, if that is not its parent's. */
	origin?: Triple;
	within?: Quadruple;
	/** The place of its set in the list of rings, and its own in the set. */
	ring?: [number, number];
	motions?: NodeMotion[];
	/** The node whose place it takes, without its turn. */
	follows?: number;
	/** The name of the one lamp in it. */
	lamp?: string;
}

/** How a solid part takes light. */
export interface StageLook {
	/**
	 * `glow` is only light, `lit` is solid with a light on it, `bars` follow the music in the game. `water` flows
	 * towards the player and down where it is below the floor.
	 */
	kind: 'solid' | 'lit' | 'glow' | 'mirror' | 'bars' | 'water' | 'cloud';
	color: Triple;
	matt: number;
	gloss: number;
	hardness?: number;
	/** How strongly the stage's fog takes the part, and from which squared distance on. */
	fog: number;
	fogStart: number;
	/** 1 if lamps lose strength on the way. */
	falloff: number;
}

export interface DirectionalLamp {
	node: number;
	at: Triple;
	turn: Quadruple;
	intensity: number;
	radius: number;
	/** The lights it is mixed from, with their shares. */
	sources: [number, number][];
}

export interface StageAir {
	/** The share of the light that is left after d metres is 1 / (1 + density * d²). */
	density: number;
	offset: number;
	/** The fog is full at the floor and gone `height` above it. */
	floor: number;
	height: number;
	/** [height from 0 below to 1 above, exponent towards the next, red, green, blue] */
	sky?: [number, number, number, number, number][];
	/** [1 to take a colour of the level, which one, strength] for each entry of the sky. */
	skyColors?: [number, number, number][];
	skyLights?: [number, number][];
}

/** Still enough to mirror the lamps, at the height of the floor. */
export interface StageWater {
	halfWidth: number;
	from: number;
	to: number;
}

export interface StageTable {
	environment: string;
	air: StageAir;
	/** `e4` is basic event type 4, `g3/5` lamp 5 of light group 3, `#ff0000/0.5` always the same. */
	sources: string[];
	/** Those whose lamps are soft beams, without a bright middle. */
	softSources?: number[];
	rings: RingSet[];
	nodes: StageNode[];
	shapes: PlainShape[];
	looks: StageLook[];
	/**
	 * [node, look, source or -1, shape, place (3), turn (4), size (3), and the share of its light that a part gives
	 * off where that is not all of it]
	 */
	solids: number[][];
	/**
	 * [node, source, place of the middle (3), turn (4), length, width, width of the glow, strength, strength in the
	 * air, and where they differ: strength at the start and end, width at the start and end]. Tubes lie along y. A
	 * width below zero is only seen in the air.
	 */
	tubes: number[][];
	/** [node, source, name of the picture, place (3), turn (4), width, height, strength, 1 if it faces the viewer] */
	glows: [number, number, string, ...number[]][];
	directional: DirectionalLamp[];
	water?: StageWater;
}

const tables = import.meta.glob<StageTable>('./measured/*.json', { import: 'default' });

function pathOf(environmentName: string): string {
	return `./measured/${environmentName}.json`;
}

export function isMeasured(environmentName: string): boolean {
	return pathOf(environmentName) in tables;
}

export function loadStageTable(environmentName: string): Promise<StageTable> {
	return tables[pathOf(environmentName)]();
}
