/** The side that new objects come from, in difficulties that turn the player. */
import {
	allowedRotation,
	isRotating,
	laneRotationAt,
	turnStep,
	type Beatmap
} from '#lib/level/index.ts';
import { keyOf } from '#lib/preview/levelChoice.ts';
import type { EditorState } from './editorState.svelte';
import {
	beatsOf,
	lanesOf,
	turnSelected,
	withLanes,
	withLanesPasted,
	type Lane
} from './laneEditing';
import type { Clipping } from './operations';

const beatTolerance = 0.002;

interface ChosenLane extends Lane {
	/** As of `keyOf`. */
	difficulty: string;
}

export class LaneTurning {
	/** Like a turn in the level: it counts from its beat on, until the next object there is. */
	private chosen = $state.raw<ChosenLane>();

	constructor(private readonly editor: EditorState) {}

	get isOffered(): boolean {
		return isRotating(this.editor.difficulty);
	}

	/** Degrees clockwise from straight ahead, at the cursor. */
	get rotation(): number {
		return this.rotationFor(this.editor.cursorBeat);
	}

	/** Whether objects are at the cursor that come from elsewhere. */
	get isTurnedAway(): boolean {
		const { cursorBeat, difficulty } = this.editor;
		const isNear = (beat: number) => Math.abs(beat - cursorBeat) < beatTolerance;
		return !this.isSeen(cursorBeat) && beatsOf(difficulty.beatmap).some(isNear);
	}

	/** Whether what begins at a beat is in the grid as it is turned at the cursor. */
	isSeen(beat: number): boolean {
		const { rotationEvents } = this.editor.difficulty.beatmap;
		return laneRotationAt(rotationEvents, beat) === this.rotation;
	}

	/** Where a new object at this beat comes from. */
	rotationFor(beat: number): number {
		const { beatmap } = this.editor.difficulty;
		if (this.chosen !== undefined && this.isStillChosen(this.chosen, beat)) {
			return this.chosen.rotation;
		}
		return laneRotationAt(beatmap.rotationEvents, beat);
	}

	private isStillChosen(chosen: ChosenLane, beat: number): boolean {
		const { difficulty } = this.editor;
		if (chosen.difficulty !== keyOf(difficulty) || beat < chosen.beat - beatTolerance) {
			return false;
		}
		const isBetween = (other: number) =>
			other > chosen.beat + beatTolerance && other < beat + beatTolerance;
		return !beatsOf(difficulty.beatmap).some(isBetween);
	}

	private choose(rotation: number): void {
		const { cursorBeat, difficulty } = this.editor;
		this.chosen = { beat: cursorBeat, rotation, difficulty: keyOf(difficulty) };
	}

	/** Turns by steps to the right, or to the left for less than 0. May return why not. */
	turn(steps: number): string | void {
		const { characteristic } = this.editor.difficulty;
		if (!this.isOffered) {
			return 'Only 360° and 90° difficulties turn.';
		}
		const before = this.rotation;
		const next = allowedRotation(characteristic, before + steps * turnStep);
		if (next === before) {
			return 'A 90° difficulty turns up to 45° to each side.';
		}
		this.choose(next);
	}

	reset(): void {
		if (this.isOffered) {
			this.choose(0);
		}
	}

	/** Turns the selected objects like `turn` does. May return a message. */
	turnSelection(steps: number): string | void {
		const { difficulty, selection } = this.editor;
		if (!this.isOffered) {
			return 'Only 360° and 90° difficulties turn.';
		}
		if (selection.size === 0) {
			return 'Select something to turn it.';
		}
		const { beatmap, characteristic } = difficulty;
		const turned = turnSelected(beatmap, selection, characteristic, steps * turnStep);
		if (turned === undefined) {
			return 'A 90° difficulty turns up to 45° to each side.';
		}
		this.chosen = undefined;
		this.editor.apply({ beatmap: turned.beatmap, selection });
		if (turned.othersCount > 0) {
			return 'Objects at the same beat always come from the same side, so they turned too.';
		}
	}

	/** The beatmap with what was just placed at a beat coming from the chosen side. */
	placed(beatmap: Beatmap, beat: number): Beatmap {
		if (!this.isOffered) {
			return beatmap;
		}
		const rotation = this.rotationFor(beat);
		this.chosen = undefined;
		return withLanes(beatmap, [{ beat, rotation }]);
	}

	/** Remembers with what is copied from where it comes. */
	copied(clipping: Clipping): Clipping {
		const { beatmap } = this.editor.difficulty;
		if (!this.isOffered) {
			return clipping;
		}
		return { ...clipping, lanes: lanesOf(beatmap, Object.values(clipping.lists).flat()) };
	}

	/** What comes from a difficulty that does not turn comes from where things come at that beat. */
	pasted(beatmap: Beatmap, { lanes, firstBeat }: Clipping, beat: number): Beatmap {
		const { difficulty } = this.editor;
		if (!this.isOffered || lanes === undefined) {
			return beatmap;
		}
		const moved = lanes.map((lane) => ({
			beat: Math.max(0, lane.beat + beat - firstBeat),
			rotation: allowedRotation(difficulty.characteristic, lane.rotation)
		}));
		this.chosen = undefined;
		return withLanesPasted(difficulty.beatmap, beatmap, moved);
	}
}
