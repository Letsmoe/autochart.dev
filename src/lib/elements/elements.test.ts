import { unzipSync, zipSync } from 'fflate';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { withStage } from '#lib/editor/stageChoice.ts';
import { LevelError, readLevel, writeLevel, type Level } from '#lib/level/index.ts';
import { copiesAt, showOf as parsedShow } from '../../../tests/support/elementMoments';
import { createLevelUpload } from '../../../tests/support/levelFixture';
import { readyChoreographies, withReady } from './choreographies';
import { copyLevel, safeSpeed, shapeLevel } from './effects';
import { channelRange, newElement, plainArrangement, plainChannel } from './kinds';
import { saberOf, withSaber } from './levelData';
import {
	copyCount,
	elementKinds,
	emptyShow,
	isBuiltIn,
	isPiece,
	type ElementShow,
	type LightElement
} from './model';
import { boundsOf, idsInLane } from './playLane';
import type { ShapePart } from './shapeBuilder';
import { shapeOf } from './shapes';
import { sharesShow, showFileName, showOf, withShow } from './showFiles';

const builtInKinds = elementKinds.filter(isBuiltIn);
const onePerKind = builtInKinds.map((kind) => newElement(kind, `the-${kind}`));

function showWith(...elements: LightElement[]): ElementShow {
	return { ...emptyShow, elements };
}

async function fixtureLevel(): Promise<Level> {
	return readLevel(createLevelUpload());
}

async function levelOfTwo(): Promise<Level> {
	const level = await fixtureLevel();
	const [first] = level.difficulties;
	const second = { ...first, name: 'Easy', fileName: 'EasyStandard.dat' };
	return { ...level, difficulties: [first, second] };
}

async function filesOf(level: Level): Promise<Record<string, Uint8Array>> {
	return unzipSync(await writeLevel(level));
}

async function writtenAndRead(level: Level): Promise<Level> {
	return readLevel(await writeLevel(level));
}

function jsonOf(file: Uint8Array): Record<string, unknown> {
	return JSON.parse(new TextDecoder().decode(file)) as Record<string, unknown>;
}

function fileOf(value: unknown): Uint8Array {
	return new TextEncoder().encode(JSON.stringify(value));
}

function showFilesOf(files: Record<string, Uint8Array>): string[] {
	return Object.keys(files).filter((name) => name.endsWith('.elements.dat'));
}

/** How far each triangle, seen by the order of its corners, faces the way its normals point. */
function facingsOf({ positions, normals, indices }: ShapePart): number[] {
	const vectorAt = (values: ArrayLike<number>, corner: number) =>
		new Vector3().fromArray(values, corner * 3);
	return Array.from({ length: indices.length / 3 }, (_, triangle) => {
		const corners = [0, 1, 2].map((corner) => indices[triangle * 3 + corner]);
		const [first, second, third] = corners.map((corner) => vectorAt(positions, corner));
		const facing = second.sub(first).cross(third.sub(first));
		return facing.dot(vectorAt(normals, corners[0]));
	});
}

describe('the light shows of a level', () => {
	it('survive writing, reading and another stage', async () => {
		const level = await fixtureLevel();
		const show = showWith(...onePerKind);
		const lit = withShow(level, level.difficulties, show);

		expect(showOf((await writtenAndRead(lit)).difficulties[0])).toEqual(show);
		const moved = withStage(lit, 'WeaveEnvironment');
		expect(showOf((await writtenAndRead(moved)).difficulties[0])).toEqual(show);
	});

	it('have a file next to the beatmap and leave the rest of the level alone', async () => {
		const level = await levelOfTwo();
		const plain = await filesOf(level);
		const lit = withShow(level, [level.difficulties[0]], showWith(onePerKind[0]));
		const files = await filesOf(lit);

		const added = Object.keys(files).filter((name) => !(name in plain));
		expect(added).toHaveLength(1);
		expect(Object.keys(plain).map(showFileName)).toContain(added[0]);
		for (const [name, content] of Object.entries(plain)) {
			expect(files[name]).toEqual(content);
		}
	});

	it('are written once if difficulties share them, and are still shared after reading', async () => {
		const level = await levelOfTwo();
		const shared = withShow(level, level.difficulties, showWith(onePerKind[0]));
		const files = await filesOf(shared);
		const contents = showFilesOf(files).map((name) => jsonOf(files[name]));

		expect(contents).toHaveLength(2);
		expect(contents.filter(({ sameAs }) => sameAs !== undefined)).toHaveLength(1);
		const [first, second] = (await writtenAndRead(shared)).difficulties;
		expect(sharesShow(first, second)).toBe(true);
	});

	it('can differ from difficulty to difficulty', async () => {
		const level = await levelOfTwo();
		const withFirst = withShow(level, [level.difficulties[0]], showWith(onePerKind[0]));
		const both = withShow(withFirst, [level.difficulties[1]], showWith(onePerKind[1]));
		const { difficulties } = await writtenAndRead(both);
		const kinds = difficulties.map((difficulty) => showOf(difficulty).elements[0].kind);
		expect(kinds.toSorted()).toEqual([onePerKind[0].kind, onePerKind[1].kind].toSorted());
	});

	it('leave nothing behind once they are empty', async () => {
		const level = await fixtureLevel();
		const lit = withShow(level, level.difficulties, showWith(...onePerKind));
		const emptied = withShow(lit, lit.difficulties, emptyShow);

		expect(emptied.difficulties[0].elements).toBeUndefined();
		expect(showFilesOf(await filesOf(emptied))).toEqual([]);
	});

	const wrong: [string, object][] = [
		['are broken', { version: 1, elements: [{ id: 'a', kind: 'toString' }] }],
		['are of another version', { version: 2, elements: [] }],
		['name a difficulty that does not exist', { version: 1, sameAs: 'NormalLawless' }],
		['name a difficulty without a show', { version: 1, sameAs: 'EasyStandard' }]
	];
	it.each(wrong)('stop a level from being read if they %s', async (_, content) => {
		const level = await fixtureLevel();
		const files = await filesOf(withShow(level, level.difficulties, showWith(onePerKind[0])));
		const [name] = showFilesOf(files);
		files[name] = fileOf(content);
		await expect(readLevel(zipSync(files))).rejects.toThrow(LevelError);
	});
});

describe('the recommended saber', () => {
	it('survives writing and reading', async () => {
		const saber = { source: 'published', id: 'abc123' } as const;
		const level = withSaber(await fixtureLevel(), saber);

		expect(saberOf(await writtenAndRead(level))).toEqual(saber);
		expect(saberOf(withSaber(level, undefined))).toBeUndefined();
	});

	it('keeps the other custom data', async () => {
		const level = await fixtureLevel();
		level.info.unknown = { _customData: { _editors: { name: 'another' } } };
		const read = await writtenAndRead(withSaber(level, { source: 'own', id: 'abc123' }));
		expect(read.info.unknown._customData).toMatchObject({ _editors: { name: 'another' } });
	});

	it('cannot be an address', async () => {
		const level = await fixtureLevel();
		const saber = { version: 1, source: 'published', id: 'https://example.org/x' };
		level.info.unknown = { _customData: { _autoChartSaber: saber } };

		await expect(writtenAndRead(level)).rejects.toThrow('recommended saber');
	});
});

describe('untrusted light shows', () => {
	const good = newElement('ring', 'ring');
	const channels = good.channels || [];
	const withChannel = (change: object) => ({
		channels: [channels[0], { ...channels[1], ...change }]
	});
	const broken: [string, object][] = [
		['an unknown kind', { kind: 'toString' }],
		['an id that is too long', { id: 'a'.repeat(101) }],
		['a missing number', { position: [0, 1] }],
		['a number as text', { rotation: ['0', 0, 0] }],
		['too many copies', { arrangement: { type: 'row', count: 100_001 } }],
		['half a copy', { arrangement: { type: 'row', count: 1.5 } }],
		['an unknown motion', { motion: { type: 'jump' } }],
		['too few channels', { channels: [channels[0]] }],
		['an unknown colour', withChannel({ color: 'red' })],
		['a colour that is code', withChannel({ color: '#fff;}' })],
		['an unknown light', withChannel({ light: { event: 9 } })],
		['a cue at no beat', { cues: [{ brightness: 1 }] }],
		['an unknown path', { cues: [{ beat: 0, position: { path: 'toString' } }] }]
	];

	it.each(broken)('with %s are refused', (_, change) => {
		expect(() => parsedShow([{ ...good, ...change }])).toThrow(LevelError);
	});

	it('as no list or with a doubled id are refused', () => {
		expect(() => parsedShow({} as object[])).toThrow(LevelError);
		expect(() => parsedShow([good, good])).toThrow(LevelError);
	});

	it('lose fields the format does not have', () => {
		const { elements } = parsedShow([{ ...good, note: '/home/somebody/file' }]);
		expect(elements).toEqual([good]);
	});
});

describe('the kinds of elements', () => {
	it.each(builtInKinds)('%s has a sound shape with all its channels', (kind) => {
		const { glow, core, body } = shapeOf(kind);
		for (const { positions, paints, phases, indices } of [glow, core, body]) {
			const corners = phases.length;
			expect(positions).toHaveLength(corners * 3);
			expect(paints).toHaveLength(corners * 3);
			expect([...positions, ...paints].every(Number.isFinite)).toBe(true);
			expect(phases.every((phase) => phase >= 0 && phase <= 1)).toBe(true);
			expect(indices.every((index) => index < corners)).toBe(true);
		}
		const used = [0, 1, 2].filter((channel) =>
			glow.paints.some((share, index) => index % 3 === channel && share > 0)
		);
		expect(used).toHaveLength(channelRange(kind)[1]);
		const triangles = (glow.indices.length + core.indices.length + body.indices.length) / 3;
		expect(triangles).toBeLessThan(4000);
		const { low, high } = boundsOf(kind);
		expect(Math.max(...high.map((value, axis) => value - low[axis]))).toBeLessThan(10);
	});

	it.each(builtInKinds.filter(isPiece))('%s fits a metre exactly', (kind) => {
		const { low, high } = boundsOf(kind);
		expect(Math.max(...high)).toBeCloseTo(0.5);
		expect(Math.min(...low)).toBeGreaterThanOrEqual(-0.5);
	});

	it.each(builtInKinds.filter(isPiece))('%s has its front outside', (kind) => {
		const { glow, core, body } = shapeOf(kind);
		const facings = [glow, core, body].flatMap(facingsOf);
		expect(facings.length).toBeGreaterThan(0);
		expect(Math.min(...facings)).toBeGreaterThan(-1e-9);
	});

	it('uploaded takes one colour or two', () => {
		const uploaded = { id: 'a', kind: 'uploaded', shape: 'abc123' };
		const [channel] = newElement('ring', 'ring').channels || [];
		const withChannels = (count: number) =>
			parsedShow([{ ...uploaded, channels: Array(count).fill(channel) }]);

		expect(withChannels(1).elements[0].channels).toHaveLength(1);
		expect(withChannels(2).elements[0].channels).toHaveLength(2);
		expect(() => withChannels(3)).toThrow(LevelError);
	});

	it.each(onePerKind)('$kind does not hide notes when it is new', (element) => {
		expect([...idsInLane(showWith(element))]).toEqual([]);
	});
});

describe('the place of elements', () => {
	it('repeats them on the other side of the lane', () => {
		const element: LightElement = { ...newElement('neonBar', 'a'), mirror: 'same' };
		const copies = copiesAt(showWith(element), 0);

		expect(copies).toHaveLength(copyCount(element));
		const [here, across] = [copies[0], copies[copies.length / 2]].map(({ place }) => place);
		expect(across[0]).toBeCloseTo(-here[0]);
		expect(across.slice(1)).toEqual(here.slice(1));
	});

	it('closes a full ring and ends a part of one', () => {
		const lastOf = (degrees: number) => {
			const arrangement = {
				...plainArrangement,
				type: 'ring',
				count: 4,
				radius: 2,
				degrees
			} as const;
			return copiesAt(showWith({ id: 'a', kind: 'orb', arrangement }), 0)[3].place;
		};
		expect(lastOf(360)).toEqual([2, 0, 0]);
		expect(lastOf(180)).toEqual([0, -2, 0]);
	});
});

describe('the lane of the notes', () => {
	const still = { id: 'a', kind: 'neonBar', position: [2.6, 1.5, -5] };
	const isInTheWay = (element: object, more: object = {}) =>
		idsInLane(parsedShow([element], more)).has('a');

	it('has to stay free, also from what only swings or is led into it', () => {
		expect(isInTheWay(still)).toBe(false);
		expect(isInTheWay({ ...still, position: [0, 1.5, -5] })).toBe(true);
		const motion = { type: 'sway', speed: 0.25, amount: 90 };
		expect(isInTheWay({ ...still, motion })).toBe(true);
		const cues = [{ beat: 8, duration: 4, position: [-2.6, 1.5, -5] }];
		expect(isInTheWay({ ...still, cues })).toBe(true);
		const groups = [{ id: 'g', members: ['a'], position: [-2.6, 0, 0] }];
		expect(isInTheWay(still, { groups })).toBe(true);
	});

	it('is not blocked by what is dark at that time', () => {
		const cues = [
			{ beat: 4, brightness: 0 },
			{ beat: 8, position: [0, 1.5, -5] }
		];
		expect(isInTheWay({ ...still, cues })).toBe(false);
	});

	it('is also blocked by a large plate whose corners are all outside', () => {
		const panel = { id: 'a', kind: 'panel', position: [0, 1.5, -10], scale: [10, 10, 1] };
		expect(isInTheWay(panel)).toBe(true);
	});
});

describe('ready choreographies', () => {
	it.each(readyChoreographies)('$name keeps its place in the song', (ready) => {
		const show = withReady(showWith(newElement('star', 'a')), ready, 32, 'new');
		const cues = [...show.elements, ...show.groups].flatMap((thing) => thing.cues || []);
		const beats = [...cues, ...show.stage].map(({ beat }) => beat);
		expect(Math.min(...beats)).toBe(32);
		expect(Math.max(...beats)).toBeLessThanOrEqual(32 + ready.beats);
		expect(show.elements[0].id).toBe('a');
	});

	it('darken everything that is there, and light it up again', () => {
		const lit = parsedShow(
			[
				{ id: 'a', kind: 'box' },
				{ id: 'b', kind: 'box' }
			],
			{ groups: [{ id: 'g', members: ['b'] }] }
		);
		const show = withReady(lit, { id: 'blackout', beats: 4 }, 8, 'dark');
		expect(show.groups.at(-1)?.members).toEqual(['a', 'g']);
		const brightnessAt = (beat: number) => copiesAt(show, beat).map(({ brightness }) => brightness);
		expect([7, 9, 13].map(brightnessAt)).toEqual([
			[1, 1],
			[0, 0],
			[1, 1]
		]);
	});
});

describe('effects', () => {
	it('never flash more than three times a second', () => {
		for (const beatsPerMinute of [60, 128, 200, 999]) {
			const speed = safeSpeed({ ...plainChannel, effect: 'pulse', speed: 4 }, beatsPerMinute);
			expect((speed * beatsPerMinute) / 60).toBeLessThanOrEqual(3);
			expect(speed).toBeGreaterThan(0);
		}
	});

	it('stay between dark and full', () => {
		for (const run of [0, 0.2, 0.5, 0.99]) {
			const levels = [
				copyLevel('pulse', run, 0),
				copyLevel('breathe', run, 0),
				copyLevel('chase', run, 0.4),
				shapeLevel(1, run, 0.3),
				shapeLevel(2, run, 0.3)
			];
			expect(levels.every((level) => level > 0 && level <= 1)).toBe(true);
		}
	});
});
