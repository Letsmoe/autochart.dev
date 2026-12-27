import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseShow, writtenShow } from '#lib/elements/parse.ts';
import { idsInLane } from '#lib/elements/playLane.ts';
import { ShowPlayer, type ShowLights } from '#lib/elements/showPlayer.ts';
import type { Cue, ElementShow, LightElement } from '#lib/elements/model.ts';
import { basicShow } from './basicShow';
import { sightOf } from './formationSight';
import { beatTimes } from './index';
import { ShowNetwork } from './showNetwork';
import { showThemeIds, type ShowThemeId } from './showThemes';
import { measureRate, measuresPerStretch, songMeasures, stretchBeats } from './songMeasures';

const beatsPerMinute = 128;
const file = readFileSync(new URL('./showNetwork.bin', import.meta.url));
const network = new ShowNetwork(new Uint8Array(file).buffer);

/** 64 beats: a quiet half with a hum, then a loud one with a kick on every beat. */
function testSong(): number[][] {
	const beats = beatTimes((64 * 60) / beatsPerMinute, (beat) => (beat * 60) / beatsPerMinute);
	const length = Math.ceil(beats[beats.length - 1] * measureRate);
	const samples = Float32Array.from({ length }, (_, index) => {
		const seconds = index / measureRate;
		const beat = (seconds * beatsPerMinute) / 60;
		const hum = 0.03 * Math.sin(2 * Math.PI * 440 * seconds);
		const kick = Math.exp(-12 * (beat % 1)) * Math.sin(2 * Math.PI * 55 * seconds);
		return hum + kick * Number(beat >= 32);
	});
	return songMeasures(samples, beats);
}

const song = testSong();
const options = { beatsPerMinute, amount: 0.5, seed: 7 };

const noTurns = { ringAngle: () => 0, laserAngle: () => 0 };
const noLights: ShowLights = {
	palette: new Float64Array(15),
	driven: () => ({ rgb: [0, 0, 0], strength: 0 })
};

function isMovement(cue: Cue): boolean {
	return ['position', 'rotation', 'scale', 'spacing', 'twist', 'radius'].some(
		(name) => name in cue
	);
}

function cueBeats(show: ElementShow): number[] {
	return show.elements.flatMap(({ cues = [] }) => cues.map(({ beat }) => beat));
}

const samplesPerBeat = 4;
const samplesPerSecond = (samplesPerBeat * beatsPerMinute) / 60;

interface Step {
	before: number[];
	now: number[];
	/** From the player, at least a few metres. */
	distance: number;
}

function difference(place: number[], other: number[]): number[] {
	return place.map((value, axis) => value - other[axis]);
}

/** The end of a piece, which also moves when it turns on the spot. */
function tipOf(matrix: ArrayLike<number>): number[] {
	return [0, 1, 2].map((axis) => matrix[9 + axis] + matrix[3 + axis] / 2);
}

/** How every piece moves from sample to sample while it is lit, in metres, and how it moved right before. */
function litSteps(show: ElementShow): Step[] {
	// Rows that flow start again one copy further back, which nobody sees
	const flowSeam = 1.5;
	const player = new ShowPlayer(show);
	const moments = Array.from({ length: 64 * samplesPerBeat }, (_, sample) => {
		const beat = sample / samplesPerBeat;
		player.at({ beat, beatsPerMinute, isCalm: false, turns: noTurns, lights: noLights });
		return Array.from(player.brightness, (brightness, copy) => ({
			isLit: brightness > 0.05,
			place: tipOf(player.matrices.subarray(copy * 12, copy * 12 + 12))
		}));
	});
	return moments.slice(2).flatMap((moment, index) => {
		const [first, second] = [moments[index], moments[index + 1]];
		const steps = moment.map(({ place }, copy) => ({
			before: difference(second[copy].place, first[copy].place),
			now: difference(place, second[copy].place),
			distance: Math.max(5, Math.hypot(...place))
		}));
		return steps.filter(
			({ before, now }, copy) =>
				[first, second, moment].every((pieces) => pieces[copy].isLit) &&
				Math.hypot(...before) < flowSeam &&
				Math.hypot(...now) < flowSeam
		);
	});
}

describe('songMeasures', () => {
	it('gives the numbers of every 8 beats and hears the loud part', () => {
		expect(song).toHaveLength(64 / stretchBeats);
		song.forEach((measures) => expect(measures).toHaveLength(measuresPerStretch));
		const loudness = song.map((measures) => measures[0]);
		expect(loudness[5]).toBeGreaterThan(loudness[1] + 0.2);
	});
});

describe('basicShow', () => {
	it('writes a show the format accepts, with something to see', () => {
		const show = basicShow(network, song, options);
		expect(show.elements.length).toBeGreaterThan(2);
		expect(() => parseShow(JSON.parse(JSON.stringify(writtenShow(show))))).not.toThrow();
	});

	it('writes the same show for the same seed and another one for another', () => {
		const first = basicShow(network, song, options);
		expect(basicShow(network, song, options)).toEqual(first);
		const other = basicShow(network, song, { ...options, seed: 8 });
		expect(other.elements.map(({ position }) => position)).not.toEqual(
			first.elements.map(({ position }) => position)
		);
	});

	it('follows its theme', { timeout: 20_000 }, () => {
		const share = (theme: ShowThemeId, isFitting: (element: LightElement) => boolean) => {
			const elements = [1, 2, 3].flatMap(
				(seed) => basicShow(network, song, { ...options, seed, theme }).elements
			);
			return elements.filter(isFitting).length / elements.length;
		};
		expect(share('tunnel', ({ arrangement }) => arrangement?.type === 'ring')).toBeGreaterThan(0.5);
		expect(share('rays', ({ arrangement }) => arrangement?.type === 'fan')).toBeGreaterThan(0.3);
		// Three or four lines that meet at the corners draw a frame
		const isFrame = ({ arrangement }: LightElement) =>
			arrangement?.type === 'ring' && arrangement.count <= 4;
		expect(share('frames', isFrame)).toBeGreaterThan(0.5);
		expect(share('pillars', ({ arrangement }) => arrangement?.type === 'ring')).toBe(0);
	});

	it('keeps the way of the notes clear with every theme', () => {
		for (const theme of showThemeIds) {
			expect([...idsInLane(basicShow(network, song, { ...options, theme }))]).toEqual([]);
		}
	});

	it('shines in every stretch of the loud half', () => {
		const loudStretches = [4, 5, 6, 7];
		for (const seed of [1, 2, 3]) {
			const { elements } = basicShow(network, song, { ...options, seed });
			const beats = elements.flatMap(({ cues = [] }) =>
				cues.filter(({ brightness }) => Boolean(brightness)).map(({ beat }) => beat)
			);
			const lit = new Set(beats.map((beat) => Math.floor(beat / stretchBeats)));
			loudStretches.forEach((stretch) => expect(lit).toContain(stretch));
		}
	});

	it('sees less of a formation far to the side than of one ahead', () => {
		const { header } = network;
		const plain = Object.fromEntries(header.slots.map(({ name }) => [name, 0]));
		const far = { ...plain, x: header.tables.spots.indexOf(Math.max(...header.tables.spots)) };
		const middle = {
			...plain,
			x: header.tables.spots.indexOf(0),
			y: header.tables.spots.indexOf(0)
		};
		expect(sightOf(header, middle)).toBeGreaterThan(sightOf(header, far));
	});

	it('never blinks: light changes gently, and most elements move', () => {
		const samplesPerBeat = 8;
		const mostChange = 0.2;
		for (const seed of [1, 2, 3]) {
			const show = basicShow(network, song, { ...options, seed });
			const player = new ShowPlayer(show);
			let before = player.brightness.slice();
			for (let sample = 0; sample < 64 * samplesPerBeat; sample++) {
				const beat = sample / samplesPerBeat;
				player.at({ beat, beatsPerMinute, isCalm: false, turns: noTurns, lights: noLights });
				const changes = player.brightness.map((value, copy) => Math.abs(value - before[copy]));
				expect(Math.max(...changes)).toBeLessThan(mostChange);
				before = player.brightness.slice();
			}
			const moving = show.elements.filter(({ cues = [] }) => cues.some(isMovement));
			expect(moving.length).toBeGreaterThan(show.elements.length / 2);
		}
	});

	it('never swings: what is lit moves on one way, and slowly', () => {
		for (const theme of showThemeIds) {
			const steps = litSteps(basicShow(network, song, { ...options, theme }));
			const speeds = steps.map(
				({ now, distance }) => (Math.hypot(...now) * samplesPerSecond) / distance
			);
			expect(Math.max(...speeds)).toBeGreaterThan(0.01);
			expect(Math.max(...speeds)).toBeLessThan(0.9);
			const agreements = steps.map(({ before, now }) =>
				now.reduce((sum, metres, axis) => sum + metres * before[axis], 0)
			);
			expect(Math.min(...agreements)).toBeGreaterThan(-1e-6);
		}
	});

	it('has everything in one group that ends the list', () => {
		const { elements, groups } = basicShow(network, song, options);
		const last = groups[groups.length - 1];
		const held = new Set(groups.flatMap(({ members }) => members));
		elements.forEach(({ id }) => expect(held).toContain(id));
		groups.slice(0, -1).forEach(({ id }) => expect(last.members).toContain(id));
	});

	it('stays within the part it is asked for and is dark at its end', () => {
		const show = basicShow(network, song, { ...options, part: [32, 48] });
		const beats = cueBeats(show);
		expect(Math.min(...beats)).toBeGreaterThanOrEqual(32);
		show.elements.forEach(({ cues = [] }) => {
			const lights = cues.filter(({ brightness }) => brightness !== undefined);
			const last = lights[lights.length - 1];
			expect(last.brightness).toBe(0);
			expect(last.beat).toBeLessThanOrEqual(48);
		});
	});
});
