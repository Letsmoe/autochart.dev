import { describe, expect, it } from 'vitest';
import {
	emptyBeatmap,
	TempoMap,
	type Beatmap,
	type ColorBox,
	type EventGroup,
	type Level,
	type LevelObject,
	type Note
} from '#lib/level/index.ts';
import { addDifficulty, takeOver } from './difficulties';
import { History } from './history';
import { applyEffect, type EffectRequest } from './lightEffects';
import {
	brushOfValue,
	eventValue,
	highlightOf,
	lookOfGroup,
	newEvent,
	painted,
	trackEvents,
	tracksOf
} from './lighting';
import { copy, flip, insert, mirror, move, moveToColumn, paste, remove } from './operations';
import { playabilityHints } from './playability';
import { estimateGrid, gridOf, halfJumpBeats, retime } from './tempoGrid';

function note(beat: number, x = 1, y = 0, color = 0, direction = 1): Note {
	return { beat, x, y, color, direction, angleOffset: 0 };
}

function beatmapWith(notes: Note[]): Beatmap {
	return { ...emptyBeatmap(), notes };
}

function levelWith(beatmap: Beatmap): Level {
	return {
		info: {
			songName: 'Test',
			songSubName: '',
			songAuthorName: '',
			levelAuthorName: '',
			beatsPerMinute: 120,
			previewStartTime: 0,
			previewDuration: 10,
			songFileName: 'song.egg',
			coverFileName: 'cover.png',
			environmentName: 'DefaultEnvironment',
			allDirectionsEnvironmentName: 'GlassDesertEnvironment',
			environmentNames: [],
			colorSchemes: [],
			songTimeOffset: 0,
			shuffle: 0,
			shufflePeriod: 0.5,
			unknown: {}
		},
		difficulties: [
			{
				characteristic: 'Standard',
				name: 'Expert',
				noteJumpSpeed: 15,
				noteJumpOffset: 0,
				environmentIndex: 0,
				colorSchemeIndex: 0,
				fileName: 'ExpertStandard.dat',
				unknown: {},
				beatmap
			}
		],
		files: new Map()
	};
}

describe('editing operations', () => {
	const first = note(1);
	const second = note(2, 2, 1, 1, 3);
	const beatmap = beatmapWith([first, second]);

	it('moves within the grid and keeps what did not change', () => {
		const moved = move(beatmap, new Set([first]), 0.5, -5, 1);
		expect(moved.beatmap.notes[0]).toMatchObject({ beat: 1.5, x: 0, y: 1 });
		expect(moved.beatmap.notes[1]).toBe(second);
		expect(moved.beatmap.bombs).toBe(beatmap.bombs);
		expect(moved.selection.has(moved.beatmap.notes[0])).toBe(true);
	});

	it('moves to a column and keeps several notes apart', () => {
		const columns = (selection: Note[], column: number) =>
			moveToColumn(beatmap, new Set(selection), column).beatmap.notes.map(({ x }) => x);
		expect(columns([first], 3)).toEqual([3, 2]);
		expect(columns([first, second], 0)).toEqual([0, 1]);
		expect(columns([first, second], 3)).toEqual([2, 3]);
		expect(moveToColumn(beatmap, new Set([first]), 1).beatmap).toBe(beatmap);
	});

	it('swaps top and bottom, which keeps the colour', () => {
		const tilted = { ...note(1, 0, 0, 1, 6), angleOffset: 10 };
		const low = { beat: 1, x: 0, y: 0, width: 1, height: 2, duration: 1 };
		const edit = flip({ ...beatmapWith([tilted]), walls: [low] }, new Set([tilted, low]));
		expect(edit.beatmap.notes).toEqual([{ ...tilted, y: 2, direction: 4, angleOffset: -10 }]);
		expect(edit.beatmap.walls).toEqual([{ ...low, y: 3 }]);
	});

	it('mirrors place, colour and direction', () => {
		const [, mirrored] = mirror(beatmap, new Set([second])).beatmap.notes;
		expect(mirrored).toMatchObject({ x: 1, color: 0, direction: 2 });
	});

	it('copies and pastes relative to the cursor', () => {
		const clipping = copy(beatmap, new Set([first, second]));
		const pasted = paste(beatmap, clipping!, 8);
		expect(pasted.beatmap.notes.map((item) => item.beat)).toEqual([1, 2, 8, 9]);
		expect(pasted.selection.size).toBe(2);
		expect(paste(pasted.beatmap, clipping!, 8).beatmap.notes).toHaveLength(4);
	});

	it('takes arcs and chains along with their notes', () => {
		const arc = {
			beat: 1,
			color: 0,
			x: 1,
			y: 0,
			direction: 1,
			headMultiplier: 1,
			tailBeat: 3,
			tailX: 1,
			tailY: 2,
			tailDirection: 0,
			tailMultiplier: 1,
			midAnchor: 0
		};
		const withArc = insert(beatmap, 'arcs', [arc]).beatmap;
		const moved = move(withArc, new Set([first]), 0, 1, 0).beatmap;
		expect(moved.arcs[0]).toMatchObject({ x: 2, tailX: 1 });
		expect(remove(withArc, new Set([first])).beatmap.arcs).toHaveLength(0);
	});
});

describe('history', () => {
	it('undoes and redoes, with one step for a whole drag', () => {
		const history = new History(0);
		history.push(1);
		history.push(2, 'drag');
		history.push(3, 'drag');
		expect(history.undo()).toBe(1);
		expect(history.undo()).toBe(0);
		expect(history.undo()).toBe(0);
		expect(history.redo()).toBe(1);
		expect(history.redo()).toBe(3);
		history.undo();
		history.push(7);
		expect(history.canRedo).toBe(false);
	});
});

describe('beat grid', () => {
	it('finds tempo and offset from heard beats', () => {
		const heard = Array.from(
			{ length: 60 },
			(_, index) => Math.round((0.31 + (index * 60) / 128) * 100) / 100
		);
		const grid = estimateGrid(heard)!;
		expect(grid.beatsPerMinute).toBe(128);
		expect(grid.firstBeatSeconds).toBeCloseTo(0.31, 2);
	});

	it('keeps every moment and the reaction time when the grid changes', () => {
		const level = levelWith(beatmapWith([note(3), note(10.5)]));
		const retimed = retime(level, { beatsPerMinute: 174, firstBeatSeconds: 0.21 });
		const difficulty = retimed.difficulties[0];
		const tempo = new TempoMap(174, difficulty.beatmap.bpmEvents);
		expect(tempo.seconds(difficulty.beatmap.notes[0].beat)).toBeCloseTo(1.5, 3);
		expect(tempo.seconds(difficulty.beatmap.notes[1].beat)).toBeCloseTo(5.25, 3);
		expect(gridOf(retimed, difficulty).firstBeatSeconds).toBeCloseTo(0.21, 3);
		// A whole beat of the grid falls on the first beat's moment.
		expect((tempo.beat(0.21) * 1000) % 1000).toBeCloseTo(0, 0);
		const jumpSeconds = (beatsPerMinute: number, offset: number) =>
			(halfJumpBeats(beatsPerMinute, 15, offset) * 60) / beatsPerMinute;
		expect(jumpSeconds(174, difficulty.noteJumpOffset)).toBeCloseTo(jumpSeconds(120, 0), 3);
	});
});

describe('flipping what only Mapping Extensions knows', () => {
	it.each([
		['an arrow', 1030, 1150],
		['one past half a turn', 1270, 1270],
		['a turned dot', 2045, 2135]
	])('mirrors %s from top to bottom', (_, direction, flippedDirection) => {
		const precise = { ...note(1, 1.5, 4), direction };
		const edit = flip(beatmapWith([precise]), new Set([precise]));
		expect(edit.beatmap.notes[0]).toMatchObject({ x: 1.5, y: -2, direction: flippedDirection });
	});
});

describe('playability hints', () => {
	const tempo = new TempoMap(120);

	it('warns of repeated swings, shared places and notes inside walls', () => {
		const beatmap = beatmapWith([note(4), note(4.5), note(8, 0, 0), note(12, 2, 0, 1)]);
		beatmap.bombs = [{ beat: 12, x: 2, y: 0 }];
		beatmap.walls = [{ beat: 7.5, duration: 2, x: 0, y: 0, width: 1, height: 5 }];
		const messages = playabilityHints(beatmap, tempo).map((hint) => hint.message);
		expect(messages.some((message) => message.includes('same swing'))).toBe(true);
		expect(messages).toContain('Two objects share one place.');
		expect(messages).toContain('A note or bomb is inside a wall.');
	});

	it('accepts alternating swings', () => {
		const beatmap = beatmapWith([note(4, 1, 0, 0, 1), note(5, 1, 0, 0, 0)]);
		expect(playabilityHints(beatmap, tempo)).toEqual([]);
	});
});

describe('lighting', () => {
	const request = (change: Partial<EffectRequest>): EffectRequest => ({
		effect: 'strobe',
		tracks: tracksOf('DefaultEnvironment').filter((track) => track.kind === 'light'),
		firstBeat: 0,
		endBeat: 16,
		stepBeats: 0.25,
		beatsPerMinute: 120,
		brush: { color: 0, style: 'on', brightness: 1 },
		...change
	});

	it('keeps strobes within the flash limit', () => {
		const tracks = tracksOf('DefaultEnvironment').slice(0, 1);
		const { beatmap } = applyEffect(emptyBeatmap(), request({ tracks }));
		const flashes = beatmap.basicEvents.filter((event) => event.value !== 0);
		// 16 beats at 120 are 8 seconds.
		expect(flashes.length).toBeLessThanOrEqual(8 * 3);
		const whole = applyEffect(emptyBeatmap(), request({})).beatmap.basicEvents;
		const backFlashes = whole.filter((event) => event.type === 0 && event.value !== 0);
		expect(backFlashes.length).toBeLessThanOrEqual(8 * 2);
	});

	it('replaces what the chosen tracks had in the span', () => {
		const before = emptyBeatmap();
		before.basicEvents = [{ beat: 1, type: 0, value: 1, floatValue: 1 }];
		const after = applyEffect(before, request({ effect: 'pulse', stepBeats: 4 }));
		expect(after.beatmap.basicEvents).not.toContain(before.basicEvents[0]);
		expect(after.selection.size).toBe(after.beatmap.basicEvents.length);
	});

	it('writes group events on a stage lit by groups', () => {
		const tracks = tracksOf('Dragons2Environment').filter((track) => track.kind === 'group');
		const { beatmap } = applyEffect(emptyBeatmap(), request({ effect: 'wave', tracks }));
		expect(beatmap.colorGroups.length).toBeGreaterThan(0);
		expect(trackEvents(beatmap, tracks)[0].length).toBeGreaterThan(0);
	});

	it.each(['on', 'flash', 'fade'] as const)(
		'keeps the brightness a group was given: %s',
		(style) => {
			const brush = { color: 1, style, brightness: 1 } as const;
			const group = newEvent({ kind: 'group', name: 'Wings', group: 7 }, 1, brush, 0);
			const next = painted(group, 'colorGroups', { brightness: 0.5 }) as EventGroup<ColorBox>;
			expect(lookOfGroup(next)).toEqual({ ...brush, brightness: 0.5 });
		}
	);

	it('knows which lights a track is about', () => {
		const highlights = tracksOf('DefaultEnvironment').map((track) => highlightOf(track));
		const events = [0, 1, 2, 3, 4, 1, 1, 2, 3].map((event) => ({ event }));
		expect(highlights).toEqual([...events, undefined]);
		expect(highlightOf({ kind: 'group', name: 'Wings', group: 7 })).toEqual({ group: 7 });
	});

	it('names every value of the game', () => {
		for (let value = 0; value <= 12; value++) {
			const { color, style } = brushOfValue(value);
			expect(eventValue(color, style)).toBe(value);
		}
	});
});

describe('difficulties', () => {
	it('copies a difficulty and takes over generated parts in a span', () => {
		const level = levelWith(beatmapWith([note(2), note(20)]));
		const copied = addDifficulty(level, 'Hard', level.difficulties[0]);
		expect(copied.difficulties.map((difficulty) => difficulty.name)).toEqual(['Hard', 'Expert']);

		const source = levelWith(beatmapWith([note(4, 3), note(6, 3)]));
		source.info.beatsPerMinute = 240;
		const taken = takeOver(level, level.difficulties[0], {
			source,
			sourceDifficulty: source.difficulties[0],
			part: 'notes',
			span: { firstSeconds: 0, endSeconds: 5 }
		});
		const notes: LevelObject[] = taken.difficulties[0].beatmap.notes;
		expect(notes.map((item) => item.beat)).toEqual([2, 3, 20]);
	});
});
