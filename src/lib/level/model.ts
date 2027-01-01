/** A level in memory. Times are in beats of the difficulty's tempo, columns count from the left, rows from below. */
import type { ElementShow } from '#lib/elements/model.ts';

/** Fields of the level's files that this site does not know, kept to be written back. */
export type Unknown = Record<string, unknown>;

export interface LevelObject {
	beat: number;
	unknown?: Unknown;
}

/** Cut directions by the game's numbers. */
export const CutDirection = {
	up: 0,
	down: 1,
	left: 2,
	right: 3,
	upLeft: 4,
	upRight: 5,
	downLeft: 6,
	downRight: 7,
	any: 8
} as const;

export const columnCount = 4;
export const rowCount = 3;
/** 0 is the left (red) saber, 1 the right (blue) one. */
export type SaberColor = 0 | 1;

export interface Note extends LevelObject {
	x: number;
	y: number;
	/** A `SaberColor`. */
	color: number;
	/** A `CutDirection`. */
	direction: number;
	/** Degrees added to the cut direction, counterclockwise as the player sees it. */
	angleOffset: number;
}

export interface Bomb extends LevelObject {
	x: number;
	y: number;
}

/** Rows of walls count from 0 to 4. */
export interface Wall extends LevelObject {
	duration: number;
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface Arc extends LevelObject {
	color: number;
	x: number;
	y: number;
	direction: number;
	headMultiplier: number;
	tailBeat: number;
	tailX: number;
	tailY: number;
	tailDirection: number;
	tailMultiplier: number;
	midAnchor: number;
}

export interface Chain extends LevelObject {
	color: number;
	x: number;
	y: number;
	direction: number;
	tailBeat: number;
	tailX: number;
	tailY: number;
	slices: number;
	/** The share of the way to the tail that the links cover. */
	squish: number;
}

export interface BpmEvent extends LevelObject {
	beatsPerMinute: number;
}

/** Changes how fast notes fly at the player from then on. Only version 4 of the format has it. */
export interface JumpSpeedEvent extends LevelObject {
	/** Added to the difficulty's note jump speed. */
	change: number;
	/** How the speed gets there from the event before: -1 at once, otherwise one of `eased`. */
	easing: number;
	/** 1 keeps the speed of the event before. */
	usePrevious: number;
}

export interface BasicEvent extends LevelObject {
	type: number;
	value: number;
	floatValue: number;
}

export interface BoostEvent extends LevelObject {
	on: boolean;
}

/** Turns the side from which objects come, for all that follow. */
export interface RotationEvent extends LevelObject {
	/** 1 leaves out the objects of the same beat. */
	late: number;
	/** Clockwise, added to the turns before. */
	degrees: number;
}

/**
 * Which lamps of a group a box takes. Type 1 cuts them into `param0` sections and takes section `param1`;
 * type 2 takes every `param1`-th from number `param0` on. `chunks` joins neighbours into that many runs (0: none).
 * `randomType` has bit 1 to keep the lamps' order and bit 2 to pick at random with `seed`. `limit` is the share
 * of the lamps taken (0: all); `limitAffects` has bit 1 for delays and bit 2 for values to run over that share only.
 */
export interface LightFilter {
	type: number;
	param0: number;
	param1: number;
	reversed: number;
	chunks: number;
	randomType: number;
	seed: number;
	limit: number;
	limitAffects: number;
	unknown?: Unknown;
}

/**
 * Steps given to the filtered lamps, spread over them in time and in value. Distribution type 1 spreads the
 * amount over all of them, type 2 adds it from each to the next. `affectsFirst` set to 1 spreads the value of
 * the first step too. Step beats count from the group's beat.
 */
export interface EventBox<Step> {
	filter: LightFilter;
	beatDistribution: number;
	beatDistributionType: number;
	valueDistribution: number;
	valueDistributionType: number;
	affectsFirst: number;
	easing: number;
	steps: Step[];
	unknown?: Unknown;
}

export interface ColorStep extends LevelObject {
	/** 0 switches, 1 fades from the step before, 2 keeps the step before. */
	transition: number;
	/** 0 and 1 are the stage's two colours, 2 is white, -1 none. */
	color: number;
	brightness: number;
	strobeFrequency: number;
	strobeBrightness: number;
	strobeFade: number;
}

export interface RotationStep extends LevelObject {
	/** 1 keeps the value of the step before. */
	usePrevious: number;
	easing: number;
	/** Full turns on top, for a set direction. */
	loops: number;
	degrees: number;
	/** 0 turns the shortest way, 1 clockwise, 2 counterclockwise. */
	direction: number;
}

export interface TranslationStep extends LevelObject {
	usePrevious: number;
	easing: number;
	distance: number;
}

export type ColorBox = EventBox<ColorStep>;

export interface RotationBox extends EventBox<RotationStep> {
	axis: number;
	flip: number;
}

export interface TranslationBox extends EventBox<TranslationStep> {
	axis: number;
	flip: number;
}

export interface EventGroup<Box> extends LevelObject {
	group: number;
	boxes: Box[];
}

export interface Beatmap {
	bpmEvents: BpmEvent[];
	jumpSpeedEvents: JumpSpeedEvent[];
	notes: Note[];
	bombs: Bomb[];
	walls: Wall[];
	arcs: Arc[];
	chains: Chain[];
	basicEvents: BasicEvent[];
	boostEvents: BoostEvent[];
	rotationEvents: RotationEvent[];
	colorGroups: EventGroup<ColorBox>[];
	rotationGroups: EventGroup<RotationBox>[];
	translationGroups: EventGroup<TranslationBox>[];
	unknown: Unknown;
}

export interface Difficulty {
	characteristic: string;
	/** Easy, Normal, Hard, Expert or ExpertPlus. */
	name: string;
	noteJumpSpeed: number;
	noteJumpOffset: number;
	environmentIndex: number;
	colorSchemeIndex: number;
	fileName: string;
	unknown: Unknown;
	beatmap: Beatmap;
	/** Its light show. Difficulties with the same one have the same object. */
	elements?: ElementShow;
}

/** Parts from 0 to 1. */
export interface Color {
	r: number;
	g: number;
	b: number;
	a: number;
}

export interface ColorScheme {
	useOverride: boolean;
	name: string;
	saberAColor?: Color;
	saberBColor?: Color;
	environmentColor0?: Color;
	environmentColor1?: Color;
	environmentColorW?: Color;
	obstaclesColor?: Color;
	environmentColor0Boost?: Color;
	environmentColor1Boost?: Color;
	environmentColorWBoost?: Color;
	unknown?: Unknown;
}

export interface LevelInfo {
	songName: string;
	songSubName: string;
	songAuthorName: string;
	levelAuthorName: string;
	beatsPerMinute: number;
	previewStartTime: number;
	previewDuration: number;
	songFileName: string;
	coverFileName: string;
	environmentName: string;
	allDirectionsEnvironmentName: string;
	environmentNames: string[];
	colorSchemes: ColorScheme[];
	songTimeOffset: number;
	shuffle: number;
	shufflePeriod: number;
	unknown: Unknown;
}

export interface Level {
	info: LevelInfo;
	difficulties: Difficulty[];
	/** The song and the cover, by their file names. */
	files: Map<string, Uint8Array>;
}

export const difficultyNames = ['Easy', 'Normal', 'Hard', 'Expert', 'ExpertPlus'];

export function emptyBeatmap(): Beatmap {
	return {
		bpmEvents: [],
		jumpSpeedEvents: [],
		notes: [],
		bombs: [],
		walls: [],
		arcs: [],
		chains: [],
		basicEvents: [],
		boostEvents: [],
		rotationEvents: [],
		colorGroups: [],
		rotationGroups: [],
		translationGroups: [],
		unknown: {}
	};
}
