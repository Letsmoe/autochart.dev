/** What a step of a tour is, and what it can watch. */
import type { ElementShow } from '#lib/elements/model.ts';
import type { LevelObject } from '#lib/level/index.ts';
import type { Mode, Span, Tool } from '../editorState.svelte';
import type { LightBrush } from '../lighting';

/** What of the workspace tells whether the person did what a step asks for. */
export interface Snapshot {
	playing: boolean;
	seconds: number;
	tool: Tool;
	direction: number;
	/** Notes, bombs and walls of the current difficulty. */
	objects: readonly LevelObject[];
	selection: ReadonlySet<LevelObject>;
	mode: Mode;
	tab: string;
	/** The hotkey dialog is open. */
	helping: boolean;
	/** The name of the lights the pointer is on. */
	hoveredLight: string | undefined;
	brush: LightBrush;
	lightCount: number;
	span: Span | undefined;
	show: ElementShow;
	elementCount: number;
	cueCount: number;
	chosenElementCount: number;
	stageName: string;
	/** Of the sabers, lights and walls, as one text to compare. */
	colors: string;
	/** Lines of the grid for each beat. */
	snap: number;
	isLooping: boolean;
	/** Arcs and chains. */
	joinedCount: number;
	speedChangeCount: number;
	/** The difficulty turns the player. */
	isRotating: boolean;
	/** Where new objects come from, in degrees. */
	laneRotation: number;
	/** Mapping Extensions is on for the level. */
	isExtended: boolean;
	hasTiedSides: boolean;
}

/** How the workspace has to be for a step's target to be there. */
export interface Preparation {
	tab?: string;
	mode?: Mode;
	/** Paused and seen by the player's camera, as placing in the 3D view needs it. */
	placing?: boolean;
	/** So that no selection menu lies where the step is explained. */
	clearSelection?: boolean;
}

/** Gets every change after the step began, and answers whether the step is done. */
export type Watch = (now: Snapshot) => boolean;

export interface TourStep {
	id: string;
	title: string;
	/** Values of `data-tour`. Without the first one the step is skipped. */
	targets: string[];
	/** The card keeps clear of the first target only, where there is no room beside all of them. */
	isBesideFirst?: boolean;
	/** Text, and the keys of actions from `actions.ts`. */
	text: (string | { action: string })[];
	prepare?: Preparation;
	watch?: (start: Snapshot) => Watch;
	/** The step asks for the Tab key, so it must not move the focus into the card. */
	usesTab?: boolean;
	/** Before moving on by itself, where the result is worth a longer look. */
	lingerMilliseconds?: number;
}
