import { strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readAudioData, writeAudioData } from './audioData';
import { readLevel, requirementsOf, writeLevel, type Level } from './index';
import { emptyBeatmap, type Beatmap, type JumpSpeedEvent } from './model';
import { readV3 } from './readV3';
import { readV4 } from './readV4';
import { writeV3 } from './writeV3';
import { writeLightsV4, writeV4 } from './writeV4';
import { unzip } from './zip';

const faster: JumpSpeedEvent = { beat: 8, change: 4, easing: 0, usePrevious: 0 };
const filter = { f: 1, p: 2, t: 1, r: 0, c: 0, n: 0, s: 0, l: 0, d: 0 };
const box = { f: filter, w: 1, d: 1, t: 1, b: 0, i: 2 };

/** Something of everything the format has. */
const beatmap: Beatmap = {
	...readV3({
		customData: { time: 12 },
		waypoints: [{ b: 3, x: 1, y: 0, d: 2 }],
		colorNotes: [
			{ b: 1, x: 1, y: 0, c: 0, d: 1, a: 15, customData: { color: [1, 0, 0] } },
			{ b: 2, x: 2, y: 0, c: 1, d: 1, a: 0 },
			{ b: 3, x: 2, y: 0, c: 1, d: 1, a: 0 }
		],
		bombNotes: [{ b: 2, x: 0, y: 0 }],
		obstacles: [{ b: 3, d: 1, x: 0, y: 2, w: 1, h: 3 }],
		sliders: [
			{ b: 4, c: 0, x: 1, y: 0, d: 1, mu: 1.5, tb: 6, tx: 1, ty: 2, tc: 0, tmu: 0.5, m: 2 }
		],
		burstSliders: [{ b: 7, c: 1, x: 2, y: 0, d: 1, tb: 7.1, tx: 2, ty: 1, sc: 4, s: 0.8 }],
		basicBeatmapEvents: [{ b: 0, et: 1, i: 3, f: 0.5, customData: { lightID: 2 } }],
		colorBoostBeatmapEvents: [{ b: 8, o: true }],
		lightColorEventBoxGroups: [
			{
				b: 1,
				g: 2,
				e: [
					{
						...box,
						r: 0.5,
						e: [
							{ b: 0, i: 0, c: 1, s: 1, f: 2, sb: 0.5, sf: 1 },
							{ b: 0.5, i: 1, c: 0, s: 0.2, f: 0, sb: 0, sf: 0 },
							{ b: 1, i: 2, c: 0, s: 0, f: 0, sb: 0, sf: 0 }
						]
					}
				]
			}
		],
		lightRotationEventBoxGroups: [
			{
				b: 2,
				g: 3,
				e: [{ ...box, s: 30, a: 1, r: 1, l: [{ b: 0, p: 0, e: 1, l: 2, r: 90, o: 2 }] }]
			}
		],
		lightTranslationEventBoxGroups: [
			{ b: 3, g: 4, e: [{ ...box, s: 1, a: 0, r: 0, l: [{ b: 1, p: 1, e: -1, t: 2.5 }] }] }
		],
		fxEventBoxGroups: [{ b: 4, g: 5, e: [{ ...box, s: 2, l: [1, 0] }] }],
		_fxEventsCollection: {
			_fl: [
				{ b: 1, p: 0, v: 7, i: 3 },
				{ b: 0, p: 1, v: 1, i: 0 }
			]
		}
	}),
	jumpSpeedEvents: [faster, { beat: 12, change: 0, easing: -1, usePrevious: 1 }]
};

function levelWith(beatmaps: Beatmap[]): Level {
	return {
		info: {
			songName: 'Test tone',
			songSubName: 'again',
			songAuthorName: 'Nobody',
			levelAuthorName: 'Test, and more',
			beatsPerMinute: 120,
			previewStartTime: 3,
			previewDuration: 8,
			songFileName: 'song.egg',
			coverFileName: 'cover.png',
			environmentName: 'BigMirrorEnvironment',
			allDirectionsEnvironmentName: 'GlassDesertEnvironment',
			environmentNames: ['NiceEnvironment', 'BigMirrorEnvironment'],
			colorSchemes: [
				{
					useOverride: true,
					name: 'Own',
					saberAColor: { r: 1, g: 0, b: 0.2, a: 1 },
					saberBColor: { r: 0, g: 0.4, b: 1, a: 1 }
				}
			],
			songTimeOffset: 0,
			shuffle: 0,
			shufflePeriod: 0.5,
			unknown: { _customData: { _autoChartSections: [{ seconds: 1, name: 'Verse' }] } }
		},
		difficulties: beatmaps.map((own, index) => ({
			characteristic: 'Standard',
			name: ['Hard', 'Expert'][index],
			noteJumpSpeed: 15,
			noteJumpOffset: -0.5,
			environmentIndex: 1,
			colorSchemeIndex: 0,
			fileName: `${['Hard', 'Expert'][index]}Standard.dat`,
			unknown: { _customData: { _difficultyLabel: 'Loud' } },
			beatmap: own
		})),
		files: new Map()
	};
}

async function filesOf(level: Level): Promise<Record<string, Record<string, unknown>>> {
	const files = unzip(await writeLevel(level));
	return Object.fromEntries(
		[...files].map(([name, content]) => [
			name,
			JSON.parse(strFromU8(content)) as Record<string, unknown>
		])
	);
}

describe('version 4', () => {
	it('keeps everything of a difficulty', () => {
		const read = readV4(writeV4(beatmap), writeLightsV4(beatmap));
		expect({ ...read, unknown: {} }).toEqual({ ...beatmap, unknown: {} });
		expect(read.unknown).toMatchObject({ customData: { time: 12 } });
		// The steps of the effects get new numbers
		expect(read.unknown.fxEventBoxGroups).toMatchObject([{ b: 4, g: 5, e: [{ s: 2, l: [0, 1] }] }]);
		expect(read.unknown._fxEventsCollection).toMatchObject({
			_fl: [
				{ b: 0, p: 1, v: 1, i: 0 },
				{ b: 1, p: 0, v: 7, i: 3 }
			]
		});
		const again = readV4(writeV4(read), writeLightsV4(read));
		expect(again).toEqual(read);
	});

	it('shares the data of equal objects', () => {
		const file = writeV4(beatmap);
		expect(file.colorNotes).toEqual([
			{ b: 1, i: 0, r: 0 },
			{ b: 2, i: 1, r: 0 },
			{ b: 3, i: 1, r: 0 }
		]);
		expect(file.njsEventData).toEqual([
			{ d: 4, e: 0, p: 0 },
			{ d: 0, e: -1, p: 1 }
		]);
	});

	it('gives each object its side and keeps the turns themselves', () => {
		const rotationEvents = [
			{ beat: 2, late: 0, degrees: 30 },
			{ beat: 3, late: 1, degrees: 15 },
			{ beat: 5, late: 0, degrees: -60 },
			{ beat: 90, late: 0, degrees: 15 }
		];
		const turning = { ...beatmap, rotationEvents };
		const file = writeV4(turning);
		expect(file.colorNotes).toMatchObject([{ r: 0 }, { r: 30 }, { r: 30 }]);
		expect(file.arcs).toMatchObject([{ hb: 4, hr: 45, tb: 6, tr: -15 }]);
		expect(file.chains).toMatchObject([{ hr: -15, tr: -15 }]);
		const read = readV4(file, writeLightsV4(turning));
		expect(read.rotationEvents).toEqual(rotationEvents);
		expect(read.unknown.customData).toEqual({ time: 12 });
		// What other programs write has only the sides
		const foreign = readV4({ ...file, customData: {} }, {});
		expect(foreign.rotationEvents.map(({ beat, degrees }) => [beat, degrees])).toEqual([
			[2, 30],
			[4, 15],
			[6, -60]
		]);
	});

	it('is only written for levels that need it', async () => {
		const plain = await filesOf(levelWith([{ ...beatmap, jumpSpeedEvents: [] }]));
		expect(Object.keys(plain).sort()).toEqual(['HardStandard.dat', 'Info.dat']);
		expect(plain['Info.dat']._version).toBe('2.1.0');
		expect(plain['HardStandard.dat']).toMatchObject({ version: '3.3.0' });
		expect(plain['HardStandard.dat']).not.toHaveProperty('njsEvents');

		const files = await filesOf(levelWith([beatmap, emptyBeatmap()]));
		expect(Object.keys(files).sort()).toEqual([
			'AudioData.dat',
			'ExpertStandard.dat',
			'ExpertStandard.lights.dat',
			'HardStandard.dat',
			'HardStandard.lights.dat',
			'Info.dat'
		]);
		expect(files['Info.dat']).toMatchObject({
			version: '4.0.1',
			colorSchemes: [{ overrideNotes: true, saberAColor: 'FF0033FF' }],
			difficultyBeatmaps: [
				{ beatmapAuthors: { mappers: ['Test, and more'] }, environmentNameIdx: 1 },
				{ lightshowDataFilename: 'ExpertStandard.lights.dat' }
			]
		});
	});

	it('brings a level back as it was', async () => {
		const level = levelWith([beatmap, { ...emptyBeatmap(), jumpSpeedEvents: [faster] }]);
		const read = await readLevel(await writeLevel(level));
		expect({ ...read.info, colorSchemes: [] }).toEqual({ ...level.info, colorSchemes: [] });
		expect(read.info.colorSchemes[0]).toMatchObject({ useOverride: true, name: 'Own' });
		expect(read.difficulties[0]).toMatchObject({
			noteJumpSpeed: 15,
			noteJumpOffset: -0.5,
			environmentIndex: 1,
			unknown: { _customData: { _difficultyLabel: 'Loud' } }
		});
		expect(read.difficulties.map((difficulty) => difficulty.beatmap.jumpSpeedEvents)).toEqual(
			level.difficulties.map((difficulty) => difficulty.beatmap.jumpSpeedEvents)
		);
		const again = await readLevel(await writeLevel(read));
		expect(again).toEqual(read);
	});

	it('keeps places beyond the grid and names the mod where SongCore looks for it', async () => {
		const wide = { ...beatmap, notes: [{ ...beatmap.notes[0], x: 5.5 }] };
		const level = levelWith([wide]);
		const _customData = { _requirements: ['Noodle'], _difficultyLabel: 'Wide' };
		level.difficulties[0].unknown = { _customData };
		const { difficultyBeatmaps } = (await filesOf(level))['Info.dat'];
		expect(difficultyBeatmaps).toMatchObject([
			{
				customData: { _difficultyLabel: 'Wide', requirements: ['Noodle', 'Mapping Extensions'] }
			}
		]);
		const [read] = (await readLevel(await writeLevel(level))).difficulties;
		expect(read.beatmap.notes[0].x).toBe(5.5);
		expect(requirementsOf(read)).toEqual(['Noodle', 'Mapping Extensions']);
	});

	it('keeps the speeds on this site where version 4 cannot have the tempos', async () => {
		const bpmEvents = [{ beat: 0, beatsPerMinute: 90 }];
		const level = levelWith([beatmap, { ...emptyBeatmap(), bpmEvents }]);
		expect((await filesOf(level))['Info.dat']._version).toBe('2.1.0');
		const read = await readLevel(await writeLevel(level));
		expect(read.difficulties[0].beatmap.jumpSpeedEvents).toEqual(beatmap.jumpSpeedEvents);
		expect(read.difficulties[1].beatmap.bpmEvents).toEqual(bpmEvents);
	});

	it('reads the speeds that were kept as they stood in a file of version 4', () => {
		const kept = { njsEvents: [{ b: 8, i: 1 }], njsEventData: [{}, { d: 4, e: 0, p: 0 }] };
		expect(readV3(kept).jumpSpeedEvents).toEqual([faster]);
		// Drafts from then have them among the unknown fields
		const draft = { ...emptyBeatmap(), unknown: kept };
		expect(readV3(writeV3(draft)).jumpSpeedEvents).toEqual([faster]);
		const edited = { ...draft, jumpSpeedEvents: [{ ...faster, beat: 2 }] };
		expect(readV3(writeV3(edited)).jumpSpeedEvents).toEqual(edited.jumpSpeedEvents);
	});
});

describe('the tempo in the audio data', () => {
	it('comes back as it was, also where it changes', () => {
		const bpmEvents = [
			{ beat: 0, beatsPerMinute: 133.333 },
			{ beat: 7, beatsPerMinute: 97 },
			{ beat: 64.5, beatsPerMinute: 180.5 }
		];
		const level = levelWith([{ ...beatmap, bpmEvents }]);
		const file = writeAudioData(level);
		expect(readAudioData(file)).toEqual(bpmEvents);
		const regions = file.bpmData as { si: number; ei: number; sb: number; eb: number }[];
		expect(regions.map(({ sb, eb }) => [sb, eb])).toEqual([
			[0, 7],
			[7, 64.5],
			[64.5, expect.any(Number)]
		]);
		expect(regions[1].si).toBe(regions[0].ei);
		expect(regions[2].ei).toBe(file.songSampleCount);
	});
});
