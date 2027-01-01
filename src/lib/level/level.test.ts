import { execFileSync } from 'node:child_process';
import { strFromU8, strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { LevelError, readLevel, summarizeLevel, writeLevel, type Level } from './index';
import { TempoMap } from './timing';
import { unzip } from './zip';

const songTag = 'ARTIST=Somebody Personal';

/** A real Ogg Vorbis file made by ffmpeg: a short tone with a tag. */
const song = new Uint8Array(
	execFileSync('ffmpeg', [
		...['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2'],
		...['-metadata', songTag, '-c:a', 'libvorbis', '-f', 'ogg', '-']
	])
);
const cover = new Uint8Array(
	execFileSync('ffmpeg', [
		...['-v', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=16x16', '-frames:v', '1'],
		...['-metadata', 'comment=/home/somebody/picture', '-f', 'image2pipe', '-c:v', 'png', '-']
	])
);

function archive(files: Record<string, unknown>, media = true): Uint8Array {
	const entries: [string, Uint8Array][] = Object.entries(files).map(([name, content]) => [
		name,
		strToU8(JSON.stringify(content))
	]);
	const folder = Object.keys(files)[0].slice(0, Object.keys(files)[0].lastIndexOf('/') + 1);
	if (media) {
		entries.push([`${folder}song.egg`, song], [`${folder}cover.png`, cover]);
	}
	return zipSync(Object.fromEntries(entries));
}

function infoV2(fileName = 'ExpertStandard.dat') {
	return {
		_version: '2.1.0',
		_songName: 'Test tone',
		_songAuthorName: 'Nobody',
		_levelAuthorName: 'Test',
		_beatsPerMinute: 120,
		_songFilename: 'song.egg',
		_coverImageFilename: 'cover.png',
		_environmentName: 'DefaultEnvironment',
		_customData: { _editors: {} },
		_difficultyBeatmapSets: [
			{
				_beatmapCharacteristicName: 'Standard',
				_difficultyBeatmaps: [
					{
						_difficulty: 'Expert',
						_beatmapFilename: fileName,
						_noteJumpMovementSpeed: 15,
						_customData: { _difficultyLabel: 'Loud' }
					}
				]
			}
		]
	};
}

const difficultyV3 = {
	version: '3.3.0',
	customData: { time: 12 },
	colorNotes: [{ b: 1, x: 1, y: 0, c: 0, d: 1, a: 0, customData: { color: [1, 0, 0] } }],
	bombNotes: [{ b: 2, x: 0, y: 0 }],
	obstacles: [{ b: 3, d: 1, x: 0, y: 0, w: 1, h: 5 }],
	sliders: [{ b: 4, c: 0, x: 1, y: 0, d: 1, mu: 1, tb: 6, tx: 1, ty: 2, tc: 0, tmu: 1, m: 0 }],
	burstSliders: [{ b: 7, c: 1, x: 2, y: 0, d: 1, tb: 7.1, tx: 2, ty: 1, sc: 4, s: 1 }],
	basicBeatmapEvents: [{ b: 0, et: 1, i: 3, f: 0.5 }],
	colorBoostBeatmapEvents: [{ b: 8, o: true }],
	lightColorEventBoxGroups: [
		{
			b: 1,
			g: 2,
			e: [
				{
					f: { f: 1, p: 1, t: 0, r: 0 },
					w: 1,
					d: 1,
					r: 0,
					t: 1,
					b: 0,
					i: 0,
					e: [{ b: 0, i: 0, c: 1, s: 1, f: 0 }]
				}
			]
		}
	],
	fxEventBoxGroups: [{ b: 1, g: 1, e: [] }]
};

async function roundTrip(level: Level): Promise<Level> {
	return readLevel(await writeLevel(level));
}

describe('level format', () => {
	it('reads version 3 and writes it back without losing unknown fields', async () => {
		const level = await readLevel(
			archive({ 'Info.dat': infoV2(), 'ExpertStandard.dat': difficultyV3 })
		);
		const again = await roundTrip(level);
		expect(again).toEqual(await roundTrip(again));
		const beatmap = again.difficulties[0].beatmap;
		expect(beatmap.notes[0].unknown).toEqual({ customData: { color: [1, 0, 0] } });
		expect(beatmap.unknown.fxEventBoxGroups).toEqual(difficultyV3.fxEventBoxGroups);
		expect(beatmap.unknown.customData).toEqual({ time: 12 });
		expect(again.info.unknown._customData).toEqual({ _editors: {} });
		expect(again.difficulties[0].unknown._customData).toEqual({
			_difficultyLabel: 'Loud',
			// The note with a colour of its own needs it
			_suggestions: ['Chroma']
		});
		expect([...again.files.keys()].sort()).toEqual(['cover.png', 'song.egg']);
		expect(beatmap.colorGroups[0].boxes[0].steps[0].color).toBe(1);
		expect(beatmap.arcs[0].tailBeat).toBe(6);
		expect(beatmap.chains[0].slices).toBe(4);
		expect(beatmap.boostEvents[0].on).toBe(true);
	});

	it('reads version 2', async () => {
		const level = await readLevel(
			archive({
				'folder/info.dat': infoV2(),
				'folder/ExpertStandard.dat': {
					_version: '2.0.0',
					_notes: [
						{ _time: 1, _lineIndex: 1, _lineLayer: 0, _type: 0, _cutDirection: 1 },
						{ _time: 2, _lineIndex: 2, _lineLayer: 1, _type: 3, _cutDirection: 0 }
					],
					_obstacles: [{ _time: 3, _type: 1, _lineIndex: 0, _duration: 2, _width: 2 }],
					_events: [
						{ _time: 0, _type: 100, _value: 0, _floatValue: 90 },
						{ _time: 1, _type: 5, _value: 1 },
						{ _time: 2, _type: 4, _value: 3 }
					]
				}
			})
		);
		const beatmap = (await roundTrip(level)).difficulties[0].beatmap;
		expect(beatmap.notes).toHaveLength(1);
		expect(beatmap.bombs).toHaveLength(1);
		expect(beatmap.walls[0]).toMatchObject({ y: 2, height: 3, width: 2 });
		expect(beatmap.bpmEvents[0].beatsPerMinute).toBe(90);
		expect(beatmap.boostEvents[0].on).toBe(true);
		expect(beatmap.basicEvents).toHaveLength(1);
	});

	it('reads version 4 with shared data entries and its lightshow', async () => {
		const level = await readLevel(
			archive({
				'Info.dat': {
					version: '4.0.0',
					song: { title: 'Four', author: 'Nobody' },
					audio: { bpm: 100, songFilename: 'song.egg', audioDataFilename: 'Audio.dat' },
					difficultyBeatmaps: [
						{
							characteristic: 'Standard',
							difficulty: 'Hard',
							beatmapDataFilename: 'Hard.dat',
							lightshowDataFilename: 'Lights.dat',
							beatmapAuthors: { mappers: ['A'], lighters: ['B'] }
						}
					]
				},
				'Audio.dat': { songFrequency: 1000, bpmData: [{ si: 0, ei: 1000, sb: 0, eb: 2 }] },
				'Hard.dat': {
					version: '4.0.0',
					colorNotes: [
						{ b: 1, i: 0 },
						{ b: 2, i: 0 }
					],
					colorNotesData: [{ x: 1, y: 1, c: 1, d: 1 }],
					arcs: [{ hb: 1, tb: 2, hi: 0, ti: 0, ai: 0 }],
					arcsData: [{ m: 2, tm: 3, a: 1 }]
				},
				'Lights.dat': {
					version: '4.0.0',
					basicEvents: [{ b: 1, i: 0 }],
					basicEventsData: [{ t: 2, i: 5, f: 1 }],
					eventBoxGroups: [{ t: 1, g: 3, b: 4, e: [{ f: 0, e: 0, l: [{ b: 1, i: 0 }] }] }],
					indexFilters: [{ f: 1, p: 2, t: 1 }],
					lightColorEventBoxes: [{ w: 2, d: 1, s: 0.5, t: 1 }],
					lightColorEvents: [{ e: 0, c: 1, b: 0.75 }]
				}
			})
		);
		const beatmap = level.difficulties[0].beatmap;
		expect(level.info.levelAuthorName).toBe('A, B');
		expect(beatmap.notes).toHaveLength(2);
		expect(beatmap.arcs[0]).toMatchObject({ headMultiplier: 2, tailMultiplier: 3, x: 1 });
		expect(beatmap.basicEvents[0]).toMatchObject({ type: 2, value: 5 });
		expect(beatmap.colorGroups[0].boxes[0].valueDistribution).toBe(0.5);
		expect(beatmap.colorGroups[0].boxes[0].steps[0]).toMatchObject({
			beat: 1,
			brightness: 0.75,
			transition: 1
		});
		expect(beatmap.bpmEvents[0].beatsPerMinute).toBe(120);
		expect((await roundTrip(level)).difficulties[0].beatmap.notes).toHaveLength(2);
	});

	it('summarizes a level', async () => {
		const level = await readLevel(
			archive({ 'Info.dat': infoV2(), 'ExpertStandard.dat': difficultyV3 })
		);
		const summary = summarizeLevel(level);
		expect(summary).toMatchObject({ songName: 'Test tone', beatsPerMinute: 120 });
		expect(summary.difficulties[0]).toMatchObject({ notes: 1, walls: 1, lightEvents: 3 });
	});

	it('refuses broken and hostile files with a message', async () => {
		await expect(readLevel(new Uint8Array(100))).rejects.toThrow(LevelError);
		await expect(readLevel(archive({ 'a.txt': 1 }))).rejects.toThrow('Info.dat');
		await expect(readLevel(archive({ 'Info.dat': infoV2() }))).rejects.toThrow('missing');
		await expect(readLevel(archive({ '../Info.dat': infoV2() }, false))).rejects.toThrow('unsafe');
		await expect(readLevel(zipSync({ 'Info.dat': strToU8('{nope') }))).rejects.toThrow('JSON');
	});

	it('refuses files a level does not hold', async () => {
		const files = { 'Info.dat': infoV2(), 'ExpertStandard.dat': difficultyV3, 'extra.mp3': 1 };
		await expect(readLevel(archive(files))).rejects.toThrow('extra.mp3');
		const level = await readLevel(archive(files), { dropOtherFiles: true });
		expect([...level.files.keys()].sort()).toEqual(['cover.png', 'song.egg']);
	});

	it('reads and writes a level without song and cover', async () => {
		const files = { 'Info.dat': infoV2(), 'ExpertStandard.dat': difficultyV3 };
		const level = await roundTrip(await readLevel(archive(files, false)));
		expect([...level.files.keys()]).toEqual([]);
		expect(level.difficulties[0].beatmap.notes).toHaveLength(1);
	});

	it('writes neither tags of the song and cover nor local paths', async () => {
		const info = infoV2('My secret name.dat');
		const difficulty = { ...difficultyV3, customData: { source: 'C:\\Users\\Somebody\\a.dat' } };
		const level = await readLevel(archive({ 'Info.dat': info, 'My secret name.dat': difficulty }));
		const written = unzip(await writeLevel(level));
		const text = [...written.values()].map((bytes) => strFromU8(bytes, true)).join('');
		for (const personal of ['Somebody', 'secret', '/home/']) {
			expect(text).not.toContain(personal);
		}
		const songAgain = written.get('song.egg') as Uint8Array;
		const decoded = execFileSync('ffmpeg', ['-v', 'error', '-i', '-', '-f', 's16le', '-'], {
			input: songAgain
		});
		const original = execFileSync('ffmpeg', ['-v', 'error', '-i', '-', '-f', 's16le', '-'], {
			input: song
		});
		expect(decoded.equals(original)).toBe(true);
		expect(summarizeLevel(level).durationSeconds).toBeCloseTo(2, 1);
	});

	it('stops unpacking a zip bomb at the limit', () => {
		const bomb = zipSync({ big: new Uint8Array(2_000_000) });
		const limits = { archiveBytes: 1e6, entries: 10, entryBytes: 1000, totalBytes: 1000 };
		expect(() => unzip(bomb, limits)).toThrow('allowed');
		// A directory that claims a small size does not get past the limit either.
		const view = new DataView(bomb.buffer);
		const directory = view.getUint32(bomb.length - 6, true);
		view.setUint32(directory + 24, 10, true);
		expect(() => unzip(bomb, limits)).toThrow('allowed');
	});
});

describe('tempo map', () => {
	it('converts over tempo changes both ways', () => {
		const tempo = new TempoMap(120, [{ beat: 4, beatsPerMinute: 60 }]);
		expect(tempo.seconds(6)).toBeCloseTo(4);
		expect(tempo.beat(4)).toBeCloseTo(6);
		expect(tempo.beat(1)).toBeCloseTo(2);
	});
});
