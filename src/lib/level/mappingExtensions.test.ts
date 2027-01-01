import { strFromU8, strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
	emptyBeatmap,
	encodedColumn,
	encodedRow,
	extendedCount,
	isDot,
	mirroredPrecisely,
	preciseDirection,
	readLevel,
	recordedColumn,
	requirementName,
	requirementsOf,
	turnOf,
	withDecodedPlaces,
	withEncodedPlaces,
	writeLevel,
	type Beatmap,
	type Level
} from './index';
import { unzip } from './zip';

const note = { beat: 1, x: 1, y: 0, color: 0, direction: 1, angleOffset: 0 };
const wall = { beat: 1, duration: 1, x: 0, y: 0, width: 1, height: 5 };

function beatmapWith(part: Partial<Beatmap>): Beatmap {
	return { ...emptyBeatmap(), ...part };
}

function v2Level(beatmap: object, customData: object = {}): Uint8Array {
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
					{ _difficulty: 'Expert', _beatmapFilename: 'Expert.dat', _customData: customData }
				]
			}
		]
	};
	const files = { 'Info.dat': info, 'Expert.dat': { _version: '2.0.0', ...beatmap } };
	return zipSync(
		Object.fromEntries(
			Object.entries(files).map(([name, content]) => [name, strToU8(JSON.stringify(content))])
		)
	);
}

interface WrittenInfo {
	_difficultyBeatmapSets: {
		_difficultyBeatmaps: { _customData?: { _requirements?: string[] } }[];
	}[];
}

async function writtenFiles(level: Level) {
	const files = unzip(await writeLevel(level));
	const json = (name: string) => JSON.parse(strFromU8(files.get(name) as Uint8Array)) as unknown;
	const info = json('Info.dat') as WrittenInfo;
	return {
		customData: info._difficultyBeatmapSets[0]._difficultyBeatmaps[0]._customData,
		beatmap: json('ExpertStandard.dat') as {
			colorNotes: { x: number; y: number; d: number }[];
		}
	};
}

describe('places beyond the grid', () => {
	it('are encoded as Mapping Extensions reads them', () => {
		expect([0, 3, -1, 7].map(encodedColumn)).toEqual([0, 3, -1, 7]);
		expect([0.5, 1.25, -0.5, -2.5].map(encodedColumn)).toEqual([1500, 2250, -1500, -3500]);
		expect([0.5, 2.5, 4].map(encodedRow)).toEqual([1500, 3500, 4]);
		expect([-2.5, -0.2, -1.4].map(encodedRow)).toEqual([-1500, 0, -1]);
	});

	it('come back from a file as they were', () => {
		const beatmap = beatmapWith({
			notes: [{ ...note, x: -0.5, y: 1.234 }],
			bombs: [{ beat: 1, x: 4.75, y: -3.5 }],
			walls: [{ ...wall, x: 0.1, y: 0.3, width: 0.25, height: 7.5 }],
			arcs: [
				{
					...{ beat: 1, color: 0, x: 0.5, y: 0, direction: 1030, headMultiplier: 1 },
					...{ tailBeat: 2, tailX: -1.5, tailY: 2.5, tailDirection: 1, tailMultiplier: 1 },
					midAnchor: 0
				}
			]
		});
		expect(withDecodedPlaces(withEncodedPlaces(beatmap))).toEqual(beatmap);
		const plain = beatmapWith({ notes: [note], walls: [wall] });
		expect(withEncodedPlaces(plain).notes).toBe(plain.notes);
	});

	it('read a height just below zero, which the mod counts from 2', () => {
		const walls = [{ ...wall, height: -1500 }];
		expect(withDecodedPlaces(beatmapWith({ walls })).walls[0].height).toBe(0.5);
	});

	it('fit into the one byte of a recorded play', () => {
		expect([0, 3, -1].map(recordedColumn)).toEqual([0, 3, -1]);
		// 1500 is 0x05DC
		expect(recordedColumn(0.5)).toBe(0xdc - 256);
	});
});

describe('precise directions', () => {
	it('turn clockwise from a cut down', () => {
		expect([1, 1000, 1090, 2045, 8].map(turnOf)).toEqual([0, 0, -90, -45, 0]);
		expect([turnOf(2), turnOf(3), turnOf(0)]).toEqual([-90, 90, 180]);
		expect([8, 2045, 1045, 1].map(isDot)).toEqual([true, true, false, false]);
		expect([0, -30, 30, 360].map(preciseDirection)).toEqual([1000, 1030, 1330, 1000]);
	});

	it('mirror like the mod does', () => {
		expect([1030, 2000, 1360, 3].map(mirroredPrecisely)).toEqual([1330, 2360, 1000, undefined]);
	});
});

describe('the requirement', () => {
	it('counts only what the game does not know by itself', () => {
		const plain = beatmapWith({
			notes: [{ ...note, angleOffset: 17 }],
			walls: [wall, { ...wall, x: -3, y: 2, height: 3 }]
		});
		expect(extendedCount(plain)).toBe(0);
		const extended = beatmapWith({
			notes: [
				{ ...note, x: 4 },
				{ ...note, y: 0.5 },
				{ ...note, direction: 1045 }
			],
			walls: [
				{ ...wall, width: 0.5 },
				{ ...wall, y: 3 }
			]
		});
		expect(extendedCount(extended)).toBe(5);
	});

	it('is there exactly as long as something needs it, and others stay', () => {
		const unknown = { _customData: { _requirements: [requirementName, 'Chroma'] } };
		expect(requirementsOf({ unknown, beatmap: emptyBeatmap() })).toEqual(['Chroma']);
		const beatmap = beatmapWith({ notes: [{ ...note, x: 5 }] });
		expect(requirementsOf({ unknown, beatmap })).toEqual(['Chroma', requirementName]);
		const version4 = { customData: { requirements: ['Chroma'] } };
		expect(requirementsOf({ unknown: version4, beatmap })).toEqual(['Chroma', requirementName]);
	});

	it('goes into Info.dat and out of it again', async () => {
		const notes = [{ _time: 1, _lineIndex: 1500, _lineLayer: 3000, _type: 0, _cutDirection: 1045 }];
		const level = await readLevel(v2Level({ _notes: notes }));
		const [difficulty] = level.difficulties;
		expect(difficulty.beatmap.notes).toEqual([{ ...note, x: 0.5, y: 2, direction: 1045 }]);

		const written = await writtenFiles(level);
		expect(written.customData?._requirements).toEqual([requirementName]);
		expect(written.beatmap.colorNotes[0]).toMatchObject({ x: 1500, y: 2, d: 1045 });

		const plain = await readLevel(v2Level({}, { _requirements: [requirementName] }));
		expect((await writtenFiles(plain)).customData).toBeUndefined();
	});
});

describe('walls of version 2', () => {
	it('have their height and row in the type', async () => {
		const obstacle = { _time: 1, _duration: 1, _lineIndex: 0, _width: 1 };
		const types = [1000, 1500, 4001, 504_376];
		const _obstacles = types.map((_type) => ({ ...obstacle, _type }));
		const level = await readLevel(v2Level({ _obstacles }));
		const spans = level.difficulties[0].beatmap.walls.map(({ y, height }) => [y, height]);
		expect(spans).toEqual([
			[0.334, 0],
			[0.334, 2.5],
			[0.334, 0],
			[2.834, 2.5]
		]);
	});
});
