import { describe, expect, it } from 'vitest';
import {
	changedShare,
	chartsOf,
	handmadeShare,
	isAiGenerated,
	recordGenerated,
	requestedDensity,
	recordIfGenerated,
	seedKey,
	sourceOf,
	withSource,
	objectsOf,
	type ObjectSource
} from './authorship';
import { emptyBeatmap, readLevel, writeLevel, type Beatmap, type Level, type Note } from './index';

const noteAt = (beat: number, x = 1): Note => ({
	beat,
	x,
	y: 0,
	color: 0,
	direction: 1,
	angleOffset: 0
});

const hundredNotes = Array.from({ length: 100 }, (_, index) => noteAt(index));

function levelWith(beatmap: Partial<Beatmap>, customData = {}): Level {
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
			unknown: { _customData: customData }
		},
		difficulties: [
			{
				characteristic: 'Standard',
				name: 'Expert',
				noteJumpSpeed: 16,
				noteJumpOffset: 0,
				environmentIndex: 0,
				colorSchemeIndex: 0,
				fileName: '',
				unknown: {},
				beatmap: { ...emptyBeatmap(), ...beatmap }
			}
		],
		files: new Map()
	};
}

const generated = recordGenerated(levelWith({ notes: hundredNotes }));

function edited(changes: Partial<Beatmap>, beatsPerMinute = 120): Level {
	const [difficulty] = generated.difficulties;
	const beatmap = { ...difficulty.beatmap, ...changes };
	return {
		...generated,
		info: { ...generated.info, beatsPerMinute },
		difficulties: [{ ...difficulty, beatmap }]
	};
}

describe('what a person made of a level', () => {
	it('is nothing right after generating', () => {
		expect(handmadeShare(generated)).toBe(0);
		expect(isAiGenerated(generated)).toBe(true);
	});

	it('is everything without a generator', () => {
		expect(handmadeShare(levelWith({ notes: hundredNotes }))).toBe(1);
		expect(handmadeShare(levelWith({}))).toBe(1);
	});

	it('counts changed, added and removed objects once', () => {
		const changed = [noteAt(0, 3), noteAt(1, 3), ...hundredNotes.slice(2)];
		expect(handmadeShare(edited({ notes: changed }))).toBeCloseTo(0.02);
		expect(handmadeShare(edited({ notes: hundredNotes.slice(5) }))).toBeCloseTo(0.05);
		const bombs = Array.from({ length: 100 }, (_, beat) => ({ beat, x: 0, y: 2 }));
		expect(handmadeShare(edited({ bombs }))).toBeCloseTo(0.5);
	});

	it('takes the label away from a tenth on', () => {
		expect(isAiGenerated(edited({ notes: hundredNotes.slice(9) }))).toBe(true);
		expect(isAiGenerated(edited({ notes: hundredNotes.slice(10) }))).toBe(false);
	});

	it('does not count another beat grid', () => {
		const notes = hundredNotes.map((note) => ({ ...note, beat: note.beat * 2 }));
		expect(handmadeShare(edited({ notes }, 240))).toBe(0);
	});

	it('tells two equal objects from one', () => {
		expect(handmadeShare(edited({ notes: [noteAt(0), ...hundredNotes] }))).toBeCloseTo(1 / 101);
	});

	it('survives being written to a file', async () => {
		const read = await readLevel(await writeLevel(edited({ notes: hundredNotes.slice(4) })));
		expect(handmadeShare(read)).toBeCloseTo(0.04);
	});

	it('starts with the first edit on the site for a level of the mod', () => {
		const fromMod = levelWith({ notes: hundredNotes }, { [seedKey]: 7 });
		expect(isAiGenerated(fromMod)).toBe(true);
		const recorded = recordIfGenerated(fromMod);
		expect(handmadeShare(recorded)).toBe(0);
		expect(recordIfGenerated(recorded)).toBe(recorded);
	});
});

describe('what came out of a pattern', () => {
	const inserted = Array.from({ length: 20 }, (_, index) => noteAt(200 + index, 2));
	const byHandmade = levelWith({ notes: hundredNotes });

	function withInserted(level: Level, source: ObjectSource): Level {
		const [difficulty] = level.difficulties;
		const notes = [...difficulty.beatmap.notes, ...inserted];
		const entries = objectsOf({ ...emptyBeatmap(), notes: inserted }, 120);
		const beatmap = withSource({ ...difficulty.beatmap, notes }, source, entries);
		return { ...level, difficulties: [{ ...difficulty, beatmap }] };
	}

	it('does not take the label off a generated level if it was generated', () => {
		expect(handmadeShare(withInserted(generated, 'generated'))).toBe(0);
	});

	it('does not take the label off a generated level if somebody else made it', () => {
		expect(handmadeShare(withInserted(generated, 'borrowed'))).toBe(0);
	});

	it('counts generated patterns against a handmade level', () => {
		expect(handmadeShare(withInserted(byHandmade, 'generated'))).toBeCloseTo(100 / 120);
		expect(handmadeShare(withInserted(levelWith({}), 'generated'))).toBe(0);
	});

	it('leaves a handmade level handmade with what somebody else made', () => {
		expect(handmadeShare(withInserted(byHandmade, 'borrowed'))).toBe(1);
		expect(handmadeShare(withInserted(levelWith({}), 'borrowed'))).toBe(1);
	});

	it('counts for nothing once it is removed again', () => {
		const level = withInserted(generated, 'generated');
		const [difficulty] = level.difficulties;
		const beatmap = { ...difficulty.beatmap, notes: hundredNotes };
		const removed = { ...level, difficulties: [{ ...difficulty, beatmap }] };
		expect(handmadeShare(removed)).toBe(0);
	});

	it('counts as made by hand once it is changed', () => {
		const level = withInserted(generated, 'generated');
		const [difficulty] = level.difficulties;
		const moved = inserted.map((note) => ({ ...note, x: 3 }));
		const beatmap = { ...difficulty.beatmap, notes: [...hundredNotes, ...moved] };
		const changed = { ...level, difficulties: [{ ...difficulty, beatmap }] };
		expect(handmadeShare(changed)).toBeCloseTo(20 / 120);
	});

	it('is told apart when it is saved again', () => {
		const level = withInserted(generated, 'borrowed');
		const { beatmap } = level.difficulties[0];
		expect(sourceOf(beatmap, 120, { notes: [inserted[0]] })).toBe('borrowed');
		expect(sourceOf(beatmap, 120, { notes: [hundredNotes[0]] })).toBe('generated');
		expect(sourceOf(beatmap, 120, { notes: [noteAt(500)] })).toBeUndefined();
	});

	it('survives being written to a file', async () => {
		const read = await readLevel(await writeLevel(withInserted(generated, 'generated')));
		expect(handmadeShare(read)).toBe(0);
	});
});

describe('what differs from what a chart was copied from', () => {
	const source = chartsOf(levelWith({ notes: hundredNotes }));

	it('is nothing in a copy, however it was recorded', () => {
		expect(changedShare(chartsOf(levelWith({ notes: hundredNotes })), source)).toBe(0);
		expect(changedShare(chartsOf(generated), source)).toBe(0);
	});

	it('is the share of the changed objects', () => {
		const notes = hundredNotes.slice(10);
		expect(changedShare(chartsOf(levelWith({ notes })), source)).toBeCloseTo(0.1);
	});

	it('takes the closest source for each chart', () => {
		const other = chartsOf(levelWith({ notes: [noteAt(0, 3)] }));
		const copy = chartsOf(levelWith({ notes: hundredNotes }));
		expect(changedShare(copy, [...other, ...source])).toBe(0);
	});

	it('is everything without a source', () => {
		expect(changedShare(source, [])).toBe(1);
	});
});

describe('the requested density', () => {
	it('is read from the difficulty, if the generator was given one', () => {
		const [difficulty] = levelWith({}).difficulties;
		const dense = { ...difficulty, unknown: { _customData: { _autoChartDensity: 8.5 } } };
		expect(requestedDensity(dense)).toBe(8.5);
		expect(requestedDensity(difficulty)).toBeUndefined();
	});
});
