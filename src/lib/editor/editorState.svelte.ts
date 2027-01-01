/** What is being edited, and every action on it. */
/* eslint-disable svelte/prefer-svelte-reactivity -- sets are replaced, never changed in place */
import {
	extendedCount,
	isDot,
	isPreciseDirection,
	nearestRow,
	roundedCells,
	TempoMap,
	type Arc,
	type Chain,
	type Color,
	type Difficulty,
	type JumpSpeedEvent,
	type Level,
	type LevelObject,
	type Note
} from '#lib/level/index.ts';
import { previewContent, songOf } from '#lib/preview/levelChoice.ts';
import { directionOf } from '#lib/preview/noteMotion.ts';
import type { MissedDifficulty } from '#lib/shared/rankings/missedNotes.ts';
import { Playback } from '#lib/preview/playback.svelte.ts';
import { idIfShared, present } from '#lib/sharing/chosen.ts';
import { ElementEditing } from './elements.svelte';
import { History, type LevelHistory } from './history';
import { LaneTurning } from './laneTurning.svelte';
import type { SharedEditing } from './sharedEditing.svelte';
import type { Watching } from './watching.svelte';
import { adjusted, isAdjustable } from './adjusting';
import { painted, trackEvents, tracksOf, type LightBrush, type Track } from './lighting';
import { gridLines, withLights } from './lightPlacing';
import {
	between,
	changeSelected,
	copy,
	flip,
	insert,
	listNames,
	listOf,
	mirror,
	move,
	moveToColumn,
	paste,
	remove,
	setOwnColor,
	setValues,
	type Clipping,
	type Edit,
	type ListName,
	type Selection
} from './operations';
import { aimSelected, directSelected, turned, type Aim, type FlowEdit } from './flow';
import { missedSpots } from './missedSpots';
import { playabilityHints } from './playability';
import {
	cellsOf,
	placementGridOf,
	usualGrid,
	withPlacementGrid,
	type PlacementGrid,
	type WallSpan
} from './placementGrid';
import { withProperty, type Property } from './properties';
import { partnerOf, withPartners } from './sides';
import { gridOf, retime, type Grid } from './tempoGrid';
import { columnSpanOf } from './timelineModel';
import { listsOfPart } from './difficulties';

export type Mode = 'notes' | 'lights';
/** The cues of light elements have a panel of their own, which is open while the timeline shows them. */
export type TimelineMode = Mode | 'elements';
export type Tool = 'left' | 'right' | 'bomb' | 'wall';

/** A span of the song, chosen for effects and for generating again. */
export interface Span {
	firstSeconds: number;
	endSeconds: number;
}

/** Where an opened level is from, see the fields of `EditorState`. */
export interface LevelOrigin {
	progressId: string;
	publishedId: string;
	isKept: boolean;
}

/** What the editor asks the mapper to type: where to go, or what to select. */
export type BeatQuestion = 'beat' | 'range';

export const snapChoices = [1, 2, 3, 4, 6, 8, 12, 16];
/** What belongs to one of the hands. */
const coloredLists: ListName[] = ['notes', 'arcs', 'chains'];
const beatTolerance = 0.002;
const defaultWallBeats = 1;
/** How much of the song is repeated where no span is marked. */
const loopBeats = 8;

/** Levels from elsewhere may list their objects in any order; the views rely on the order of time. */
function inTimeOrder(level: Level): Level {
	for (const { beatmap } of level.difficulties) {
		for (const name of listNames) {
			listOf(beatmap, name).sort((first, second) => first.beat - second.beat);
		}
	}
	return level;
}

function withBeatmap(level: Level, target: Difficulty, { beatmap }: Edit): Level {
	const difficulties = level.difficulties.map((difficulty) => {
		if (difficulty !== target) {
			return difficulty;
		}
		return { ...difficulty, beatmap };
	});
	return { ...level, difficulties };
}

export class EditorState {
	level = $state.raw<Level>() as Level;
	difficultyIndex = $state(0);
	selection = $state.raw<Selection>(new Set());
	/** Not so for what is only selected because it was just placed. */
	selectedByHand = $state(false);
	mode = $state<Mode>('notes');
	tool = $state<Tool>('left');
	direction = $state(1);
	snap = $state(4);
	brush = $state<LightBrush>({ color: 0, style: 'on', brightness: 1 });
	span = $state.raw<Span>();
	/** Whether the marked span is played again and again. */
	isLooping = $state(false);
	/** Whether lights on the left and right of the stage are edited as one. */
	hasTiedSides = $state(false);
	/** The names of lighting tracks that the timeline leaves out. */
	hiddenTracks = $state.raw<ReadonlySet<string>>(new Set());
	asked = $state<BeatQuestion>();
	/** The lights whose name the pointer is on, which shine alone in the 3D view. */
	hoveredTrack = $state.raw<Track>();
	/** The moment of the song under the pointer, set by the timeline. */
	pointedSeconds: () => number | undefined = () => undefined;
	/** Each tells what is under the pointer in one of the views. */
	readonly pointers = new Set<() => LevelObject | undefined>();
	/** Where players of the published level miss; loaded for its maker. */
	missed = $state.raw<MissedDifficulty[]>([]);
	/** Of the level among those in progress. */
	progressId = $state('');
	/** Of the published level this one came from. */
	readonly publishedId: string;
	/** Whether nothing would be lost by leaving the level as it was opened. */
	readonly isKept: boolean;
	canUndo = $state(false);
	canRedo = $state(false);
	readonly playback = new Playback();
	readonly elements = new ElementEditing(this);
	readonly lane = new LaneTurning(this);
	/** While others edit the level too. */
	sharing = $state.raw<SharedEditing>();
	/** While others edit the level and this person only looks on. */
	watching = $state.raw<Watching>();
	private history: LevelHistory<Level>;
	private clipping: Clipping | undefined;

	difficulty: Difficulty = $derived.by(() => {
		const found = this.level.difficulties[this.difficultyIndex];
		if (found === undefined) {
			return this.level.difficulties[0];
		}
		return found;
	});
	tempo = $derived(new TempoMap(this.level.info.beatsPerMinute, this.difficulty.beatmap.bpmEvents));
	grid = $derived(gridOf(this.level, this.difficulty));
	content = $derived(previewContent(this.level, this.difficulty));
	tracks = $derived(tracksOf(this.content.environmentName));
	shownTracks = $derived(this.tracks.filter(({ name }) => !this.hiddenTracks.has(name)));
	hints = $derived(
		playabilityHints(this.difficulty.beatmap, this.tempo, {
			noteJumpSpeed: this.difficulty.noteJumpSpeed,
			songSeconds: this.playback.durationSeconds
		})
	);
	/** For the Mapping Extensions mod. Undefined while the level does without. */
	placementGrid = $derived(placementGridOf(this.level));
	/** How many objects of the difficulty need the mod. */
	extendedCount = $derived(extendedCount(this.difficulty.beatmap));
	/** Whether objects may lie outside of the game's grid and between its cells. */
	isExtended = $derived(this.placementGrid !== undefined || this.extendedCount > 0);
	/** The columns that the timeline has lanes for. */
	columnSpan = $derived(
		columnSpanOf(
			this.difficulty.beatmap,
			cellsOf(this.placementGrid || usualGrid).map(({ x }) => x)
		)
	);
	/** Of the chosen difficulty. */
	missedHere = $derived(
		this.missed.find(
			({ characteristic, difficulty }) =>
				characteristic === this.difficulty.characteristic && difficulty === this.difficulty.name
		)
	);
	missedSpots = $derived(
		missedSpots(this.difficulty.beatmap.notes, this.tempo, this.missedHere?.notes || [])
	);

	constructor(level: Level, origin: LevelOrigin) {
		this.level = inTimeOrder(level);
		this.progressId = origin.progressId;
		this.publishedId = origin.publishedId;
		this.isKept = origin.isKept;
		this.history = new History(this.level);
		this.difficultyIndex = level.difficulties.length - 1;
		this.playback.repeatedSpan = () => this.loop;
		const song = songOf(level);
		if (song !== undefined) {
			this.playback.load(song);
		}
	}

	/** Exactly where the song is; `cursorBeat` is the grid line next to that. */
	get beat(): number {
		return this.tempo.beat(this.playback.seconds);
	}

	get cursorBeat(): number {
		return this.snapped(this.beat);
	}

	/** What is chosen of what the timeline shows. */
	get timelineSelection(): Selection {
		if (this.elements.active) {
			return this.elements.chosenCues;
		}
		return this.selection;
	}

	set timelineSelection(items: Selection) {
		if (this.elements.active) {
			this.elements.chosenCues = items;
			return;
		}
		this.selection = this.withOtherSide(items);
		this.selectedByHand = true;
	}

	/** What is played again and again. */
	get loop(): Span | undefined {
		if (!this.isLooping) {
			return undefined;
		}
		return this.span;
	}

	/** Marks a span from the cursor on if there is none. */
	toggleLoop(): void {
		if (this.loop !== undefined) {
			this.isLooping = false;
			return;
		}
		if (this.span === undefined) {
			this.repeatFrom(this.cursorBeat);
		}
		this.isLooping = true;
	}

	/** Marks the next beats and plays them again and again. */
	repeatFrom(beat: number): void {
		this.span = {
			firstSeconds: this.tempo.seconds(beat),
			endSeconds: this.tempo.seconds(beat + loopBeats)
		};
		this.isLooping = true;
	}

	clearSpan(): void {
		this.span = undefined;
		this.isLooping = false;
	}

	toggleTrack(name: string): void {
		const hidden = new Set(this.hiddenTracks);
		if (!hidden.delete(name)) {
			hidden.add(name);
		}
		this.hiddenTracks = hidden;
	}

	private withOtherSide(items: Selection): Selection {
		if (!this.hasTiedSides || this.mode !== 'lights') {
			return items;
		}
		return withPartners(this.difficulty.beatmap, this.tracks, items);
	}

	/** Whether something is selected for more than having just been placed. */
	get hasChosen(): boolean {
		return this.selection.size > 1 || (this.selection.size === 1 && this.selectedByHand);
	}

	private get pointedObject(): LevelObject | undefined {
		for (const pointer of this.pointers) {
			const object = pointer();
			if (object !== undefined) {
				return object;
			}
		}
		return undefined;
	}

	get pointedNote(): Note | undefined {
		const pointed = this.pointedObject;
		return this.difficulty.beatmap.notes.find((note) => note === pointed);
	}

	isNote(object: LevelObject): boolean {
		return this.difficulty.beatmap.notes.some((note) => note === object);
	}

	private listWith(object: LevelObject): ListName | undefined {
		return listNames.find((name) => listOf(this.difficulty.beatmap, name).includes(object));
	}

	/** Whether the wheel changes something about it. */
	canAdjust(object: LevelObject): boolean {
		const name = this.listWith(object);
		return name === 'notes' || (name !== undefined && isAdjustable(name));
	}

	/** Makes walls longer, lights brighter and lasers faster, or the opposite. */
	adjustSelection(steps: number, joinKey = ''): void {
		const edit = changeSelected(this.difficulty.beatmap, this.selection, (item, name) =>
			adjusted(item, name, steps, this.snap)
		);
		this.apply(edit, joinKey);
	}

	setProperty(property: Property, value: number): void {
		this.apply(
			withProperty(this.difficulty.beatmap, this.selection, property, value, this.isExtended)
		);
	}

	/** Undefined brings the usual colours back. */
	setOwnColor(color?: Color): void {
		this.apply(setOwnColor(this.difficulty.beatmap, this.selection, color), 'ownColor');
	}

	/** Whether keys for notes have one to work on. Not so for one just placed, as the next tool is chosen then. */
	get hasTarget(): boolean {
		if (this.mode !== 'notes' || this.elements.active) {
			return false;
		}
		const pointed = this.pointedObject;
		return this.hasChosen || (pointed !== undefined && !this.selection.has(pointed));
	}

	private choosePointed(): void {
		const pointed = this.pointedObject;
		if (pointed !== undefined && this.mode === 'notes') {
			this.select(pointed, false);
		}
	}

	/** The nearest line of the grid. Lines count from the grid's first beat, which is a whole beat. */
	snapped(beat: number): number {
		return Math.max(0, Math.round(beat * this.snap) / this.snap);
	}

	seekBeat(beat: number): void {
		this.playback.seek(this.tempo.seconds(beat));
	}

	stepCursor(steps: number): void {
		this.seekBeat(Math.max(0, this.cursorBeat + steps / this.snap));
	}

	setLevel(level: Level, joinKey = ''): void {
		this.show(this.history.push(level, joinKey));
	}

	/** Like `setLevel`, for a level that was made from an earlier one, as at the start of a drag. */
	setLevelFrom(from: Level, level: Level, joinKey = ''): void {
		if (from === this.level) {
			this.setLevel(level, joinKey);
			return;
		}
		this.setLevel(this.history.carriedOver(from, level), joinKey);
	}

	/** From now on, changes also go to others and theirs come here. */
	startSharing(sharing: SharedEditing): void {
		this.sharing = sharing;
		this.history = sharing;
		this.showOthers(sharing.level);
		sharing.follow((level) => this.showOthers(level));
	}

	/** From now on, only what others do changes the level. */
	startWatching(watching: Watching): void {
		this.watching = watching;
		this.history = watching;
		this.showOthers(watching.level);
		watching.follow((level) => this.showOthers(level));
	}

	/** Takes over what others have changed. What is chosen stays chosen as far as it is there. */
	showOthers(level: Level): void {
		if (level === this.level) {
			return;
		}
		const difficultyId = idIfShared(this.difficulty);
		const selection = present(this.selection, level);
		const chosenCues = present(this.elements.chosenCues, level);
		this.show(level);
		const index = level.difficulties.findIndex((other) => idIfShared(other) === difficultyId);
		if (index >= 0) {
			this.difficultyIndex = index;
		}
		this.selection = selection;
		this.elements.chosenCues = chosenCues;
	}

	/** The same objects as they are in the level now. */
	inLevel<Item extends LevelObject>(items: ReadonlySet<Item>): ReadonlySet<Item> {
		if (this.sharing === undefined) {
			return items;
		}
		return present(items, this.level) as ReadonlySet<Item>;
	}

	private show(level: Level): void {
		const songChanged = songOf(level) !== songOf(this.level);
		this.level = level;
		this.canUndo = this.history.canUndo;
		this.canRedo = this.history.canRedo;
		const song = songOf(level);
		if (songChanged && song !== undefined) {
			this.playback.load(song);
		}
	}

	undo(): void {
		this.show(this.history.undo());
		this.selection = new Set();
	}

	redo(): void {
		this.show(this.history.redo());
		this.selection = new Set();
	}

	/** Takes over an edit of the current difficulty. */
	apply(edit: Edit, joinKey = ''): void {
		this.setLevel(withBeatmap(this.level, this.difficulty, edit), joinKey);
		this.selection = edit.selection;
	}

	deleteSelection(): void {
		if (this.elements.active) {
			this.elements.removeChosen();
			return;
		}
		if (this.selection.size > 0) {
			this.apply(remove(this.difficulty.beatmap, this.selection));
		}
	}

	/** Light elements have no beat, only their cues do; they move away from the player instead. */
	moveSelection(beats: number, columns: number, rows: number, joinKey = ''): void {
		if (this.elements.active && this.elements.hasChosenCues && beats !== 0) {
			this.elements.startMovingCues(joinKey)(beats);
			return;
		}
		if (this.elements.active) {
			this.elements.nudge(columns, rows, Math.sign(beats), joinKey);
			return;
		}
		if (this.selection.size > 0) {
			const { beatmap } = this.difficulty;
			const edit = move(beatmap, this.selection, beats, columns, rows, this.isExtended);
			this.apply(edit, joinKey);
		}
	}

	/** By cells of the placement grid, which may be smaller or larger than those of the game. */
	stepSelection(beats: number, columns: number, rows: number): void {
		const { cellWidth, cellHeight } = this.placementGrid || usualGrid;
		if (this.elements.active) {
			this.moveSelection(beats, columns, rows);
			return;
		}
		this.moveSelection(beats, columns * cellWidth, rows * cellHeight);
	}

	/** Without a grid, the level is no longer meant for Mapping Extensions. */
	setPlacementGrid(grid: PlacementGrid | undefined): void {
		this.setLevel(withPlacementGrid(this.level, grid), 'placement-grid');
	}

	/** For a drag: moves the selection from where it is now, however often it is called. */
	startMoving(joinKey: string): (beats: number, columns: number) => void {
		if (this.elements.active) {
			return this.elements.startMovingCues(joinKey);
		}
		const { difficulty, selection, level, isExtended } = this;
		let latest = level;
		return (beats, columns) => {
			const edit = move(difficulty.beatmap, selection, beats, columns, 0, isExtended);
			const next = withBeatmap(level, difficulty, edit);
			this.setLevelFrom(latest, next, joinKey);
			this.selection = this.inLevel(edit.selection);
			latest = next;
		};
	}

	mirrorSelection(): void {
		if (this.elements.active) {
			this.elements.mirror();
			return;
		}
		if (this.selection.size > 0) {
			this.apply(mirror(this.difficulty.beatmap, this.selection));
		}
	}

	/** Swaps top and bottom of the selected notes and walls. */
	flipSelection(): void {
		if (this.mode === 'notes' && !this.elements.active && this.selection.size > 0) {
			this.apply(flip(this.difficulty.beatmap, this.selection));
		}
	}

	/** Gives one note, arc or chain to the other hand, and the rest of the selection if it is a part of it. */
	swapColorOf(object: LevelObject): void {
		const name = this.listWith(object);
		if (name !== undefined && coloredLists.includes(name)) {
			this.select(object, false);
			this.swapColors();
		}
	}

	/** Gives each selected note, arc and chain to the other hand. */
	swapColors(): void {
		if (this.selection.size === 0) {
			return;
		}
		const edit = changeSelected(this.difficulty.beatmap, this.selection, (item, name) => {
			if (!coloredLists.includes(name)) {
				return item;
			}
			const colored = item as Note;
			return { ...colored, color: 1 - colored.color };
		});
		this.apply(edit);
	}

	setSelected(values: object, joinKey = ''): void {
		if (this.selection.size > 0) {
			this.apply(setValues(this.difficulty.beatmap, this.selection, values), joinKey);
		}
	}

	/** For new notes and the selected ones. Returns what else changed, if anything. */
	chooseDirection(direction: number): string {
		this.direction = direction;
		if (this.selection.size === 0) {
			return '';
		}
		const { beatmap } = this.difficulty;
		return this.applyFlow(directSelected(beatmap, this.selection, this.tempo, direction));
	}

	/** Turns the note under the pointer or the selected ones counterclockwise. Returns a message, if any. */
	turnNotes(degrees: number, joinKey = ''): string {
		this.choosePointed();
		if (this.selectedNotes().length === 0) {
			return 'Select a note to turn it.';
		}
		const { beatmap } = this.difficulty;
		const edit = aimSelected(beatmap, this.selection, this.tempo, (note) => turned(note, degrees));
		return this.applyFlow(edit, joinKey);
	}

	/** Returns what else changed, if anything. */
	setAngleOffset(angleOffset: number): string {
		const { beatmap } = this.difficulty;
		const edit = aimSelected(beatmap, this.selection, this.tempo, (note) => {
			let { direction } = note;
			if (isPreciseDirection(direction)) {
				({ direction } = turned(note, 0));
			}
			return { direction, angleOffset };
		});
		return this.applyFlow(edit);
	}

	/** Gives the selected notes the same aim. Returns what else changed, if anything. */
	aimNotes(aim: Aim): string {
		const { beatmap } = this.difficulty;
		return this.applyFlow(aimSelected(beatmap, this.selection, this.tempo, () => aim));
	}

	private applyFlow(edit: FlowEdit, joinKey = ''): string {
		this.apply(edit, joinKey);
		if (edit.followerCount === 0) {
			return '';
		}
		if (edit.followerCount === 1) {
			return 'Turned 1 more note to avoid a reset.';
		}
		return `Turned ${edit.followerCount} more notes to avoid a reset.`;
	}

	/** Moves what is under the pointer or selected. */
	moveToColumn(column: number): void {
		this.choosePointed();
		const { beatmap } = this.difficulty;
		const edit = moveToColumn(beatmap, this.selection, column, this.isExtended);
		if (edit.beatmap !== beatmap) {
			this.apply(edit);
		}
	}

	copySelection(): void {
		if (this.elements.active) {
			this.elements.copy();
			return;
		}
		const clipping = copy(this.difficulty.beatmap, this.selection);
		if (clipping !== undefined) {
			this.clipping = this.lane.copied(clipping);
		}
	}

	cutSelection(): void {
		this.copySelection();
		this.deleteSelection();
	}

	/** May return why that is not possible. */
	pasteAt(beat: number): string | void {
		if (this.elements.active) {
			return this.elements.paste(beat);
		}
		if (this.clipping === undefined) {
			return 'Nothing is copied yet.';
		}
		const edit = paste(this.difficulty.beatmap, this.clipping, beat);
		this.apply({ ...edit, beatmap: this.lane.pasted(edit.beatmap, this.clipping, beat) });
	}

	pasteAtCursor(): string | void {
		return this.pasteAt(this.cursorBeat);
	}

	/** Under the pointer if that is on the timeline, otherwise at the cursor. */
	pasteAtPointer(): string | void {
		const seconds = this.pointedSeconds();
		if (seconds === undefined) {
			return this.pasteAtCursor();
		}
		return this.pasteAt(this.snapped(this.tempo.beat(seconds)));
	}

	/** Everything the current mode shows, within the span if one is chosen. */
	selectAll(): void {
		if (this.elements.active) {
			this.elements.selectAll();
			return;
		}
		let [firstBeat, endBeat] = [-Infinity, Infinity];
		if (this.span !== undefined) {
			firstBeat = this.tempo.beat(this.span.firstSeconds);
			endBeat = this.tempo.beat(this.span.endSeconds);
		}
		this.selectBeats(firstBeat, endBeat);
	}

	/** Everything the current mode shows, from the first beat to just before the other. */
	selectBeats(firstBeat: number, endBeat: number): void {
		if (this.elements.active) {
			this.elements.chooseCuesBetween(firstBeat, endBeat);
			return;
		}
		const { beatmap } = this.difficulty;
		let names: ListName[] = [...listsOfPart('notes'), 'jumpSpeedEvents'];
		if (this.mode === 'lights') {
			names = listsOfPart('lights');
		}
		const hidden = this.tracks.filter(({ name }) => this.hiddenTracks.has(name));
		const unseen = new Set(trackEvents(beatmap, hidden).flat());
		const items = between(beatmap, names, firstBeat, endBeat);
		this.selection = new Set(items.filter((item) => !unseen.has(item)));
		this.selectedByHand = true;
	}

	/** Chooses something the timeline shows. */
	select(item: LevelObject, adding: boolean): void {
		this.selectedByHand = true;
		if (!adding) {
			if (!this.timelineSelection.has(item)) {
				this.timelineSelection = new Set([item]);
			}
			return;
		}
		if (!this.timelineSelection.has(item)) {
			this.timelineSelection = new Set([...this.timelineSelection, item]);
			return;
		}
		const gone = this.withOtherSide(new Set([item]));
		this.timelineSelection = new Set([...this.timelineSelection].filter((one) => !gone.has(one)));
	}

	/** Chooses only this, also if it was chosen together with others. */
	selectOnly(item: LevelObject): void {
		this.selectedByHand = true;
		this.timelineSelection = new Set([item]);
	}

	/** Places what the tool holds, replacing what is in that place. */
	place(beat: number, x: number, y: number, { angleOffset = 0 } = {}): void {
		this.selectedByHand = false;
		if (this.tool === 'wall') {
			this.placeWall(beat, { x, y, width: 1 });
			return;
		}
		const beatmap = this.difficulty.beatmap;
		const here = (item: Note | { beat: number; x: number; y: number }) =>
			Math.abs(item.beat - beat) < beatTolerance && item.x === x && item.y === y;
		const occupied = new Set<LevelObject>([
			...beatmap.notes.filter(here),
			...beatmap.bombs.filter(here)
		]);
		const cleared = remove(beatmap, occupied).beatmap;
		if (this.tool === 'bomb') {
			this.applyPlaced(insert(cleared, 'bombs', [{ beat, x, y } as LevelObject]), beat);
			return;
		}
		let color = 0;
		if (this.tool === 'right') {
			color = 1;
		}
		const note: Note = { beat, x, y, color, direction: this.direction, angleOffset };
		this.applyPlaced(insert(cleared, 'notes', [note]), beat);
	}

	private applyPlaced(edit: Edit, beat: number): void {
		this.apply({ ...edit, beatmap: this.lane.placed(edit.beatmap, beat) });
	}

	/** Without a height, walls from the lowest row stand on the floor; others hang from their row up. */
	placeWall(beat: number, { x, y, width, height }: WallSpan): void {
		this.selectedByHand = false;
		const row = Math.max(0, y);
		const wall = {
			beat,
			x,
			y: row,
			width,
			height: height || Math.max(1, roundedCells(5 - row)),
			duration: defaultWallBeats
		};
		this.applyPlaced(insert(this.difficulty.beatmap, 'walls', [wall]), beat);
	}

	private selectedNotes(): Note[] {
		return this.difficulty.beatmap.notes.filter((note) => this.selection.has(note));
	}

	/** Whether something selected belongs to one of the hands. */
	get hasColors(): boolean {
		return coloredLists.some((name) =>
			listOf(this.difficulty.beatmap, name).some((item) => this.selection.has(item))
		);
	}

	get canAddArc(): boolean {
		const notes = this.selectedNotes();
		return notes.length === 2 && notes[0].color === notes[1].color;
	}

	get canAddChain(): boolean {
		const notes = this.selectedNotes();
		return notes.length === 1 && !isDot(notes[0].direction);
	}

	/** An arc from the first of two selected notes of one colour to the second. */
	addArc(): string {
		if (!this.canAddArc) {
			return 'Select two notes of one colour to join them with an arc.';
		}
		const [head, tail] = this.selectedNotes();
		const arc: Arc = {
			beat: head.beat,
			color: head.color,
			x: head.x,
			y: head.y,
			direction: head.direction,
			headMultiplier: 1,
			tailBeat: tail.beat,
			tailX: tail.x,
			tailY: tail.y,
			tailDirection: tail.direction,
			tailMultiplier: 1,
			midAnchor: 0
		};
		this.apply(insert(this.difficulty.beatmap, 'arcs', [arc]));
		return '';
	}

	/** Two cells along the cut, but not out of a grid that has an edge. */
	private chainTail({ x, y, direction }: Note): Pick<Chain, 'tailX' | 'tailY'> {
		const way = directionOf(direction);
		if (isPreciseDirection(direction)) {
			return { tailX: roundedCells(x + way.x * 2), tailY: nearestRow(y + way.y * 2) };
		}
		const [tailX, tailY] = [x + Math.sign(way.x) * 2, y + Math.sign(way.y) * 2];
		if (this.isExtended) {
			return { tailX: roundedCells(tailX), tailY: nearestRow(tailY) };
		}
		const inside = (value: number, highest: number) => Math.min(highest, Math.max(0, value));
		return { tailX: inside(tailX, 3), tailY: inside(tailY, 2) };
	}

	/** A chain from a selected note along its cut. */
	addChain(): string {
		const [head] = this.selectedNotes();
		if (head === undefined || isDot(head.direction)) {
			return 'Select a note with a direction to make a chain of it.';
		}
		const chain: Chain = {
			beat: head.beat,
			color: head.color,
			x: head.x,
			y: head.y,
			direction: head.direction,
			tailBeat: head.beat + 1 / 16,
			...this.chainTail(head),
			slices: 5,
			squish: 1
		};
		this.apply(insert(this.difficulty.beatmap, 'chains', [chain]));
		return '';
	}

	/** Notes get faster at this beat, or slower. Replaces a change at the same beat. */
	placeJumpSpeed(beat: number, change = 0): void {
		const { beatmap } = this.difficulty;
		const here = beatmap.jumpSpeedEvents.filter(
			(event) => Math.abs(event.beat - beat) < beatTolerance
		);
		const cleared = remove(beatmap, new Set(here)).beatmap;
		const event: JumpSpeedEvent = { beat, change, easing: -1, usePrevious: 0 };
		this.apply(insert(cleared, 'jumpSpeedEvents', [event]));
		this.selectedByHand = true;
	}

	/** The track and the same lights on the other side, if both are edited as one. */
	private tracksToPlaceOn(track: Track): Track[] {
		if (!this.hasTiedSides) {
			return [track];
		}
		return [track, partnerOf(track, this.tracks)].filter((one) => one !== undefined);
	}

	/** Places an event on a lighting track, replacing one at the same beat. */
	placeLight(track: Track, beat: number, value = 1): void {
		this.selectedByHand = false;
		const light = { brush: this.brush, value };
		this.apply(withLights(this.difficulty.beatmap, this.tracksToPlaceOn(track), [beat], light));
	}

	/** For a drag: places an event on every line of the grid up to a beat, however often it is called. */
	startDrawingLights(track: Track, startBeat: number, joinKey: string): (beat: number) => void {
		const { difficulty, level, snap } = this;
		const tracks = this.tracksToPlaceOn(track);
		const light = { brush: this.brush, value: 1 };
		let latest = level;
		return (beat) => {
			const beats = gridLines(startBeat, beat, snap);
			const edit = withLights(difficulty.beatmap, tracks, beats, light);
			const next = withBeatmap(level, difficulty, edit);
			this.setLevelFrom(latest, next, joinKey);
			this.selection = this.inLevel(edit.selection);
			this.selectedByHand = false;
			latest = next;
		};
	}

	/** Gives the brush and the selected events a new colour, style or brightness. */
	paint(change: Partial<LightBrush>, joinKey = ''): void {
		this.brush = { ...this.brush, ...change };
		if (this.selection.size === 0) {
			return;
		}
		const edit = changeSelected(this.difficulty.beatmap, this.selection, (item, name: ListName) =>
			painted(item, name, change)
		);
		this.apply(edit, joinKey);
	}

	setGrid(grid: Grid): void {
		this.selection = new Set();
		if (this.sharing !== undefined) {
			this.show(this.sharing.setGrid(grid));
			return;
		}
		this.setLevel(retime(this.level, grid), 'grid');
	}

	dispose(): void {
		this.sharing?.stop();
		this.watching?.stop();
		this.playback.clear();
	}
}
