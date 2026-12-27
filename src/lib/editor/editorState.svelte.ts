/** What is being edited, and every action on it. */
/* eslint-disable svelte/prefer-svelte-reactivity -- sets are replaced, never changed in place */
import {
	TempoMap,
	type Arc,
	type Chain,
	type Difficulty,
	type Level,
	type LevelObject,
	type Note
} from '#lib/level/index.ts';
import { previewContent, songOf } from '#lib/preview/levelChoice.ts';
import { Playback } from '#lib/preview/playback.svelte.ts';
import { ElementEditing } from './elements.svelte';
import { History } from './history';
import {
	painted,
	trackEvents,
	tracksOf,
	listOfTrack,
	newEvent,
	type LightBrush,
	type Track
} from './lighting';
import {
	between,
	changeSelected,
	copy,
	insert,
	listNames,
	listOf,
	mirror,
	move,
	paste,
	remove,
	setValues,
	type Clipping,
	type Edit,
	type ListName,
	type Selection
} from './operations';
import { playabilityHints } from './playability';
import { gridOf, retime, type Grid } from './tempoGrid';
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

export const snapChoices = [1, 2, 3, 4, 6, 8, 12, 16];
/** What belongs to one of the hands. */
const coloredLists: ListName[] = ['notes', 'arcs', 'chains'];
const beatTolerance = 0.002;
const defaultWallBeats = 1;

/** Levels from elsewhere may list their objects in any order; the views rely on the order of time. */
function inTimeOrder(level: Level): Level {
	for (const { beatmap } of level.difficulties) {
		for (const name of listNames) {
			listOf(beatmap, name).sort((first, second) => first.beat - second.beat);
		}
	}
	return level;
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
	/** The lights whose name the pointer is on, which shine alone in the 3D view. */
	hoveredTrack = $state.raw<Track>();
	/** The moment of the song under the pointer, set by the timeline. */
	pointedSeconds: () => number | undefined = () => undefined;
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
	private history: History<Level>;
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
	hints = $derived(playabilityHints(this.difficulty.beatmap, this.tempo));

	constructor(level: Level, origin: LevelOrigin) {
		this.level = inTimeOrder(level);
		this.progressId = origin.progressId;
		this.publishedId = origin.publishedId;
		this.isKept = origin.isKept;
		this.history = new History(this.level);
		this.difficultyIndex = level.difficulties.length - 1;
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
		this.selection = items;
		this.selectedByHand = true;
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
		this.history.push(level, joinKey);
		this.show(level);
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
		const current = this.difficulty;
		const changed = { ...current, beatmap: edit.beatmap };
		const difficulties = this.level.difficulties.map((difficulty) => {
			if (difficulty !== current) {
				return difficulty;
			}
			return changed;
		});
		this.setLevel({ ...this.level, difficulties }, joinKey);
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
			this.apply(move(this.difficulty.beatmap, this.selection, beats, columns, rows), joinKey);
		}
	}

	/** For a drag: moves the selection from where it is now, however often it is called. */
	startMoving(joinKey: string): (beats: number, columns: number) => void {
		if (this.elements.active) {
			return this.elements.startMovingCues(joinKey);
		}
		const { beatmap } = this.difficulty;
		const { selection } = this;
		return (beats, columns) => this.apply(move(beatmap, selection, beats, columns, 0), joinKey);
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

	copySelection(): void {
		if (this.elements.active) {
			this.elements.copy();
			return;
		}
		this.clipping = copy(this.difficulty.beatmap, this.selection) || this.clipping;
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
		this.apply(paste(this.difficulty.beatmap, this.clipping, beat));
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
		let names = listsOfPart('notes');
		if (this.mode === 'lights') {
			names = listsOfPart('lights');
		}
		let [firstBeat, endBeat] = [-Infinity, Infinity];
		if (this.span !== undefined) {
			firstBeat = this.tempo.beat(this.span.firstSeconds);
			endBeat = this.tempo.beat(this.span.endSeconds);
		}
		this.selection = new Set(between(this.difficulty.beatmap, names, firstBeat, endBeat));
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
		const next = new Set(this.timelineSelection);
		if (!next.delete(item)) {
			next.add(item);
		}
		this.timelineSelection = next;
	}

	/** Places what the tool holds, replacing what is in that place. */
	place(beat: number, x: number, y: number, width = 1): void {
		this.selectedByHand = false;
		if (this.tool === 'wall') {
			this.placeWall(beat, x, y, width);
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
			this.apply(insert(cleared, 'bombs', [{ beat, x, y } as LevelObject]));
			return;
		}
		let color = 0;
		if (this.tool === 'right') {
			color = 1;
		}
		const note: Note = { beat, x, y, color, direction: this.direction, angleOffset: 0 };
		this.apply(insert(cleared, 'notes', [note]));
	}

	/** Walls from the lowest row stand on the floor; others hang from their row up. */
	private placeWall(beat: number, x: number, y: number, width: number): void {
		let [row, height] = [0, 5];
		if (y > 0) {
			[row, height] = [y, 5 - y];
		}
		const wall = { beat, x, y: row, width, height, duration: defaultWallBeats };
		this.apply(insert(this.difficulty.beatmap, 'walls', [wall]));
	}

	private selectedNotes(): Note[] {
		return this.difficulty.beatmap.notes.filter((note) => this.selection.has(note));
	}

	/** An arc from the first of two selected notes of one colour to the second. */
	addArc(): string {
		const [head, tail, ...more] = this.selectedNotes();
		if (tail === undefined || more.length > 0 || head.color !== tail.color) {
			return 'Select two notes of one colour to join them with an arc.';
		}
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

	/** A chain from a selected note along its cut to the edge of the grid. */
	addChain(): string {
		const [head] = this.selectedNotes();
		if (head === undefined || head.direction === 8) {
			return 'Select a note with a direction to make a chain of it.';
		}
		const horizontal = [0, 0, -1, 1, -1, 1, -1, 1][head.direction];
		const vertical = [1, -1, 0, 0, 1, 1, -1, -1][head.direction];
		const inside = (value: number, highest: number) => Math.min(highest, Math.max(0, value));
		const chain: Chain = {
			beat: head.beat,
			color: head.color,
			x: head.x,
			y: head.y,
			direction: head.direction,
			tailBeat: head.beat + 1 / 16,
			tailX: inside(head.x + horizontal * 2, 3),
			tailY: inside(head.y + vertical * 2, 2),
			slices: 5,
			squish: 1
		};
		this.apply(insert(this.difficulty.beatmap, 'chains', [chain]));
		return '';
	}

	/** Places an event on a lighting track, replacing one at the same beat. */
	placeLight(track: Track, beat: number, value = 1): void {
		this.selectedByHand = false;
		const [current] = trackEvents(this.difficulty.beatmap, [track]);
		const taken = current.filter((event) => Math.abs(event.beat - beat) < beatTolerance);
		const cleared = remove(this.difficulty.beatmap, new Set(taken)).beatmap;
		const event = newEvent(track, beat, this.brush, value);
		this.apply(insert(cleared, listOfTrack(track), [event]));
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
		this.setLevel(retime(this.level, grid), 'grid');
	}

	dispose(): void {
		this.playback.clear();
	}
}
