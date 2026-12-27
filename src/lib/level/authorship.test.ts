import { describe, expect, it } from 'vitest';
import {
	handmadeShare,
	isAiGenerated,
	recordGenerated,
	recordIfGenerated,
	seedKey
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
