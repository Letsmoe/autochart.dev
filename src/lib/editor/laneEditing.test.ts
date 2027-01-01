import { describe, expect, it } from 'vitest';
import {
	emptyBeatmap,
	laneRotationAt,
	TempoMap,
	type Beatmap,
	type Note,
	type RotationEvent
} from '#lib/level/index.ts';
import { starsOf } from '#lib/rating/starRating.ts';
import {
	laneChanges,
	lanesOf,
	turnSelected,
	withAllowedLanes,
	withLanes,
	withLanesPasted
} from './laneEditing';
import { copy, mirror, move, paste } from './operations';
import { playabilityHints } from './playability';

function note(beat: number, x = 1, y = 0, color = 0): Note {
	return { beat, x, y, color, direction: 1, angleOffset: 0 };
}

function beatmapWith(beats: number[], rotationEvents: RotationEvent[] = []): Beatmap {
	return { ...emptyBeatmap(), notes: beats.map((beat) => note(beat)), rotationEvents };
}

function turn(beat: number, degrees: number, late = 0): RotationEvent {
	return { beat, late, degrees };
}

function sidesOf({ notes, rotationEvents }: Beatmap): number[] {
	return notes.map(({ beat }) => laneRotationAt(rotationEvents, beat));
}

describe('turning objects', () => {
	it('leaves everything else where it was', () => {
		const beatmap = beatmapWith([1, 2, 3, 4], [turn(3, 15)]);
		const turned = withLanes(beatmap, [{ beat: 2, rotation: -30 }]);
		expect(sidesOf(turned)).toEqual([0, -30, 15, 15]);
	});

	it('leaves no turns behind when it is turned back', () => {
		const beatmap = beatmapWith([1, 2, 3]);
		const turned = withLanes(beatmap, [{ beat: 2, rotation: 30 }]);
		expect(turned.rotationEvents).toHaveLength(2);
		expect(withLanes(turned, [{ beat: 2, rotation: 0 }]).rotationEvents).toEqual([]);
	});

	it('works next to late turns', () => {
		const beatmap = beatmapWith([1, 2, 3], [turn(2, 45, 1)]);
		const turned = withLanes(beatmap, [{ beat: 2, rotation: 15 }]);
		expect(sidesOf(turned)).toEqual([0, 15, 45]);
	});

	it('turns the selection and counts what has to come along', () => {
		const beatmap = beatmapWith([1, 2, 2, 3]);
		const turned = turnSelected(beatmap, new Set([beatmap.notes[1]]), '360Degree', -15);
		expect(turned?.othersCount).toBe(1);
		expect(turned && sidesOf(turned.beatmap)).toEqual([0, -15, -15, 0]);
	});

	it('refuses more than 45° in 90Degree, except on the way back', () => {
		const beatmap = beatmapWith([1, 2], [turn(1, 45), turn(2, 30)]);
		const [first, second] = beatmap.notes;
		expect(turnSelected(beatmap, new Set([first]), '90Degree', 15)).toBeUndefined();
		expect(turnSelected(beatmap, new Set([first]), '360Degree', 15)).toBeDefined();
		const back = turnSelected(beatmap, new Set([second]), '90Degree', -15);
		expect(back && sidesOf(back.beatmap)).toEqual([45, 60]);
	});

	it('brings all sides within the limit', () => {
		const beatmap = beatmapWith([1, 2, 3], [turn(1, 90), turn(2, -180), turn(3, 90)]);
		expect(sidesOf(withAllowedLanes(beatmap, '90Degree'))).toEqual([45, -45, 0]);
	});
});

describe('editing in a level that turns', () => {
	const beatmap = beatmapWith([1, 2, 3], [turn(2, 30), turn(3, -30)]);
	const selection = new Set([beatmap.notes[1]]);

	it('moves objects together with their side', () => {
		const moved = move(beatmap, selection, 3, 0, 0).beatmap;
		expect(moved.notes.map(({ beat }) => beat)).toEqual([1, 3, 5]);
		expect(sidesOf(moved)).toEqual([0, 0, 30]);
	});

	it('lets what is moved join what rests at its new beat', () => {
		expect(sidesOf(move(beatmap, selection, 1, 0, 0).beatmap)).toEqual([0, 0, 0]);
	});

	it('mirrors the side', () => {
		expect(sidesOf(mirror(beatmap, selection).beatmap)).toEqual([0, -30, 0]);
	});

	it('pastes objects with their side', () => {
		const clipping = copy(beatmap, selection);
		if (clipping === undefined) throw new Error('Nothing was copied.');
		const pasted = paste(beatmap, clipping, 7).beatmap;
		const lanes = lanesOf(beatmap, selection).map((lane) => ({ ...lane, beat: 7 }));
		expect(sidesOf(withLanesPasted(beatmap, pasted, lanes))).toEqual([0, 30, 0, 30]);
	});

	it('knows where the side changes', () => {
		expect(laneChanges(beatmap)).toEqual([
			{ beat: 2, rotation: 30 },
			{ beat: 3, rotation: 0 }
		]);
		expect(laneChanges(beatmapWith([1, 2]))).toEqual([]);
	});
});

describe('judging a level that turns', () => {
	const tempo = new TempoMap(120, []);

	it('does not take notes from another side for hidden or in a wall', () => {
		const wall = { beat: 10, duration: 2, x: 1, y: 0, width: 2, height: 5 };
		const inWall = { ...beatmapWith([11]), walls: [wall] };
		const messages = (beatmap: Beatmap) =>
			playabilityHints(beatmap, tempo).map(({ message }) => message);
		const hint = 'A note or bomb is inside a wall.';
		expect(messages(inWall)).toContain(hint);
		expect(messages({ ...inWall, rotationEvents: [turn(11, 45)] })).not.toContain(hint);
	});

	it('gives the same stars as without the turns', () => {
		const beats = Array.from({ length: 200 }, (_, index) => index / 2);
		const turns = beats.map((beat) => turn(beat, 15));
		const starsWith = (rotationEvents: RotationEvent[]) =>
			starsOf(
				{
					characteristic: '360Degree',
					name: 'Expert',
					noteJumpSpeed: 16,
					noteJumpOffset: 0,
					environmentIndex: 0,
					colorSchemeIndex: 0,
					fileName: '',
					unknown: {},
					beatmap: beatmapWith(beats, rotationEvents)
				},
				120
			);
		expect(starsWith(turns)).toBe(starsWith([]));
		expect(starsWith(turns)).toBeGreaterThan(0);
	});
});
