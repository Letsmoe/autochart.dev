import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { tinyPng } from '../../../tests/support/levelFixture';
import { makeSong } from '../../../tests/support/songs';
import {
	allowedRotation,
	laneRotationAt,
	readLevel,
	writeLevel,
	type Level,
	type RotationEvent
} from './index';
import { withEarlierTurns } from './rotationFormats';

const song = makeSong('Round');

function turn(beat: number, degrees: number, late = 0): RotationEvent {
	return { beat, late, degrees };
}

function infoV2(characteristic = '360Degree', more: object = {}) {
	return {
		_version: '2.1.0',
		_songName: 'Round',
		_beatsPerMinute: 120,
		_songFilename: 'song.egg',
		_coverImageFilename: 'cover.png',
		_environmentName: 'DefaultEnvironment',
		_difficultyBeatmapSets: [
			{
				_beatmapCharacteristicName: characteristic,
				_difficultyBeatmaps: [{ _difficulty: 'Expert', _beatmapFilename: 'Chart.dat' }]
			}
		],
		...more
	};
}

function read(info: object, chart: object): Promise<Level> {
	return readLevel(
		zipSync({
			'Info.dat': strToU8(JSON.stringify(info)),
			'Chart.dat': strToU8(JSON.stringify(chart)),
			'song.egg': song,
			'cover.png': tinyPng()
		})
	);
}

async function again(level: Level): Promise<Level> {
	return readLevel(await writeLevel(level));
}

function turnsOf(level: Level): RotationEvent[] {
	return level.difficulties[0].beatmap.rotationEvents;
}

describe('the side objects come from', () => {
	it('adds up turns, late ones only for what follows', () => {
		const events = [turn(2, 30), turn(4, -45, 1), turn(4, 15)];
		const sides = [1, 2, 3, 4, 4.5].map((beat) => laneRotationAt(events, beat));
		expect(sides).toEqual([0, 30, 30, 45, 0]);
	});

	it('goes around the player', () => {
		expect(laneRotationAt([turn(0, 180), turn(1, 30)], 1)).toBe(-150);
		expect(laneRotationAt([turn(0, 360)], 1)).toBe(0);
	});

	it('is only limited in front of the player for 90Degree', () => {
		expect(allowedRotation('90Degree', 60)).toBe(45);
		expect(allowedRotation('90Degree', -60)).toBe(-45);
		expect(allowedRotation('360Degree', 195)).toBe(-165);
	});
});

describe('turns in level files', () => {
	it('keeps those of version 3 with their order and unknown fields', async () => {
		const rotationEvents = [
			{ b: 1, e: 1, r: 15 },
			{ b: 1, e: 0, r: -30.5, customData: { note: 'x' } }
		];
		const level = await read(infoV2(), { version: '3.3.0', rotationEvents });
		expect(turnsOf(level)).toEqual([
			turn(1, 15, 1),
			{ ...turn(1, -30.5), unknown: { customData: { note: 'x' } } }
		]);
		expect(turnsOf(await again(level))).toEqual(turnsOf(level));
	});

	it('takes those of version 2 from its events', async () => {
		const values = [0, 1, 2, 3, 4, 5, 6, 7, 1450];
		const events = values.map((value, beat) => ({ _time: beat, _type: 14, _value: value }));
		events.push({ _time: 9, _type: 15, _value: 4 }, { _time: 9, _type: 1, _value: 3 });
		const level = await read(infoV2(), { _version: '2.6.0', _events: events });
		const degrees = [-60, -45, -30, -15, 15, 30, 45, 60, 90];
		expect(turnsOf(level)).toEqual([...degrees.map((by, beat) => turn(beat, by)), turn(9, 15, 1)]);
		expect(level.difficulties[0].beatmap.basicEvents).toHaveLength(1);
		expect(turnsOf(await again(level))).toEqual(turnsOf(level));
	});

	it('takes those of version 4 from its objects, by most of a beat', async () => {
		const chart = {
			version: '4.0.0',
			colorNotes: [
				{ b: 1, r: 30, i: 0 },
				{ b: 2, r: 30, i: 0 },
				{ b: 3, r: -15, i: 0 },
				{ b: 3, r: -15, i: 0 }
			],
			colorNotesData: [{ x: 1, y: 0, c: 0, d: 1, a: 0 }],
			bombNotes: [{ b: 3, r: 60, i: 0 }],
			bombNotesData: [{ x: 0, y: 0 }]
		};
		const level = await read(infoV2(), chart);
		const sides = [1, 2, 3].map((beat) => laneRotationAt(turnsOf(level), beat));
		expect(sides).toEqual([30, 30, -15]);
	});

	it('takes both ends of the arcs and chains of version 4', async () => {
		const chart = {
			version: '4.1.0',
			arcs: [{ hb: 1, tb: 2, hr: 15, tr: -30, hi: 0, ti: 0, ai: 0 }],
			arcsData: [{ m: 1, tm: 1, a: 0 }],
			chains: [{ hb: 3, tb: 3.5, hr: 180, tr: 180, i: 0, ci: 0 }],
			chainsData: [{ tx: 1, ty: 2, c: 4, s: 1 }],
			colorNotesData: [{ x: 1, y: 0, c: 0, d: 1, a: 0 }]
		};
		const level = await read(infoV2(), chart);
		const sides = [1, 2, 3, 3.5].map((beat) => laneRotationAt(turnsOf(level), beat));
		expect(sides).toEqual([15, -30, 180, 180]);
	});

	it('takes the turns of version 4 files whose objects have none', async () => {
		const chart = {
			version: '4.0.0',
			spawnRotations: [{ b: 2, i: 0 }],
			spawnRotationsData: [{ t: 1, r: 30 }]
		};
		const level = await read(infoV2(), chart);
		expect(turnsOf(level)).toEqual([turn(2, 30, 1)]);
		expect(level.difficulties[0].beatmap.unknown).not.toHaveProperty('spawnRotations');
	});

	it('takes up turns that earlier saves have among the lights, but only where levels turn', async () => {
		const basicEvents = [
			{ beat: 1, type: 14, value: 5, floatValue: 1 },
			{ beat: 2, type: 1, value: 3, floatValue: 1 }
		];
		const level = await read(infoV2(), { version: '3.3.0' });
		const [difficulty] = level.difficulties;
		const earlier = { ...difficulty, beatmap: { ...difficulty.beatmap, basicEvents } };
		const { beatmap } = withEarlierTurns(earlier);
		expect(beatmap.rotationEvents).toEqual([turn(1, 30)]);
		expect(beatmap.basicEvents).toEqual([basicEvents[1]]);
		const standard = withEarlierTurns({ ...earlier, characteristic: 'Standard' });
		expect(standard.beatmap.basicEvents).toEqual(basicEvents);
	});
});

describe('the stage of levels that turn', () => {
	it('is the one for all directions in files that list none', async () => {
		const stage = { _allDirectionsEnvironmentName: 'GlassDesertEnvironment' };
		const level = await again(await read(infoV2('360Degree', stage), { version: '3.3.0' }));
		const { environmentNames } = level.info;
		expect(environmentNames[level.difficulties[0].environmentIndex]).toBe('GlassDesertEnvironment');
		expect(level.info.environmentName).toBe('DefaultEnvironment');
	});

	it('changes nothing in other levels', async () => {
		const level = await read(infoV2('Standard'), { version: '3.3.0' });
		expect(level.info.environmentNames).toEqual([]);
		expect(level.difficulties[0].environmentIndex).toBe(0);
	});
});
