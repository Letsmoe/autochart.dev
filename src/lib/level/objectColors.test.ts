import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { setOwnColor } from '#lib/editor/operations.ts';
import {
	emptyBeatmap,
	ownColorOf,
	readLevel,
	suggestionsOf,
	withOwnColor,
	writeLevel,
	type Level
} from './index';

const note = { beat: 1, x: 1, y: 0, color: 0, direction: 1, angleOffset: 0 };
const wall = { beat: 1, duration: 1, x: 0, y: 0, width: 1, height: 5 };
const green = { r: 0, g: 1, b: 0.5, a: 1 };

function v2Level(): Promise<Level> {
	const info = {
		_version: '2.1.0',
		_songName: 'Test',
		_beatsPerMinute: 120,
		_songFilename: 'song.egg',
		_coverImageFilename: 'cover.png',
		_difficultyBeatmapSets: [
			{
				_beatmapCharacteristicName: 'Standard',
				_difficultyBeatmaps: [
					{ _difficulty: 'Expert', _beatmapFilename: 'Expert.dat', _noteJumpMovementSpeed: 16 }
				]
			}
		]
	};
	const beatmap = {
		_version: '2.0.0',
		_notes: [
			{ _time: 1, _lineIndex: 1, _lineLayer: 0, _type: 0, _cutDirection: 1 },
			{
				...{ _time: 2, _lineIndex: 1, _lineLayer: 0, _type: 0, _cutDirection: 0 },
				_customData: { _color: [0, 1, 0.5], _spin: 3 }
			}
		],
		_obstacles: [],
		_events: []
	};
	return readLevel(
		zipSync({
			'Info.dat': strToU8(JSON.stringify(info)),
			'Expert.dat': strToU8(JSON.stringify(beatmap))
		})
	);
}

describe('colours of single objects', () => {
	it('come and go without touching other custom data', () => {
		const spinning = { ...note, unknown: { q: 1, customData: { spin: 3 } } };
		const colored = withOwnColor(spinning, green);
		expect(ownColorOf(colored)).toEqual(green);
		expect(withOwnColor(colored)).toEqual(spinning);
		expect(withOwnColor(withOwnColor(note, green))).toEqual(note);
	});

	it('are left out where a file has something else there', () => {
		for (const color of ['red', [1, 0], [1, 0, 'x'], null]) {
			expect(ownColorOf({ beat: 0, unknown: { customData: { color } } })).toBeUndefined();
		}
	});

	it('are for the selected notes and walls only', () => {
		const bomb = { beat: 1, x: 2, y: 0 };
		const beatmap = { ...emptyBeatmap(), notes: [note, { ...note }], bombs: [bomb], walls: [wall] };
		const edit = setOwnColor(beatmap, new Set([beatmap.notes[0], bomb, wall]), green);
		expect(edit.beatmap.notes.map(ownColorOf)).toEqual([green, undefined]);
		expect(edit.beatmap.walls.map(ownColorOf)).toEqual([green]);
		expect(edit.beatmap.bombs).toEqual([bomb]);
	});

	it('name Chroma once, beside what was suggested before', () => {
		const colored = { ...emptyBeatmap(), walls: [withOwnColor(wall, green)] };
		expect(suggestionsOf(undefined, emptyBeatmap())).toEqual([]);
		expect(suggestionsOf(['Other'], colored)).toEqual(['Other', 'Chroma']);
		expect(suggestionsOf(['Chroma'], colored)).toEqual(['Chroma']);
	});

	it('are read from version 2 and survive versions 3 and 4', async () => {
		const level = await v2Level();
		const [difficulty] = level.difficulties;
		expect(difficulty.beatmap.notes.map(ownColorOf)).toEqual([undefined, green]);
		const changes = { beat: 1, change: 2, easing: -1, usePrevious: 0 };
		for (const jumpSpeedEvents of [[], [changes]]) {
			const beatmap = { ...difficulty.beatmap, jumpSpeedEvents };
			const again = await readLevel(
				await writeLevel({ ...level, difficulties: [{ ...difficulty, beatmap }] })
			);
			const [read] = again.difficulties;
			expect(read.beatmap.notes.map(ownColorOf)).toEqual([undefined, green]);
			expect(JSON.stringify(read.unknown)).toContain('uggestions":["Chroma"]');
		}
	});
});
