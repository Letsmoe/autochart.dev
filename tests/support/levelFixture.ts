/** Levels made up for tests. */
import { deflateSync } from 'node:zlib';
import { strToU8, zipSync } from 'fflate';
import { makeSong } from './songs';

/** The part of a level's details about its song. */
export const ownSong = { songLicence: 'own', songSource: '' } as const;

export interface FixtureOptions {
	songName?: string;
	levelAuthorName?: string;
	/** Instead of the one made up for the name. */
	song?: Uint8Array;
	environmentName?: string;
	noteCount?: number;
	difficulty?: string;
}

function crc32(bytes: Uint8Array): number {
	let crc = 0xffffffff;
	for (const byte of bytes) {
		crc ^= byte;
		for (let bit = 0; bit < 8; bit += 1) {
			crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
		}
	}
	return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Buffer {
	const chunk = Buffer.concat([Buffer.from(type), data]);
	const length = Buffer.alloc(4);
	length.writeUInt32BE(data.length);
	const checksum = Buffer.alloc(4);
	checksum.writeUInt32BE(crc32(chunk));
	return Buffer.concat([length, chunk, checksum]);
}

/** A 2 × 2 picture with any packed pixels, so also one of any size that shows nothing. */
export function pngOf(packedPixels: Uint8Array): Uint8Array {
	const header = Buffer.from([0, 0, 0, 2, 0, 0, 0, 2, 8, 2, 0, 0, 0]);
	const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
	const chunks = [
		signature,
		pngChunk('IHDR', header),
		pngChunk('IDAT', packedPixels),
		pngChunk('IEND', new Uint8Array())
	];
	return new Uint8Array(Buffer.concat(chunks));
}

/** A 2 × 2 picture. */
export function tinyPng(): Uint8Array {
	const pixels = Buffer.from([0, 255, 84, 104, 70, 168, 255, 0, 70, 168, 255, 255, 84, 104]);
	return pngOf(deflateSync(pixels));
}

/** The first page of an Ogg Vorbis file: looks like a song, but holds no sound. */
export const songStart = new Uint8Array(
	Buffer.concat([
		Buffer.from('OggS'),
		Buffer.from([0, 2, ...Array<number>(20).fill(0), 1, 30]),
		Buffer.from([1]),
		Buffer.from('vorbis'),
		Buffer.alloc(23)
	])
);

/** A version 2 level with one difficulty of two notes a second, without song and cover. */
export function levelFiles(options: FixtureOptions = {}): Record<string, Uint8Array> {
	const {
		songName = 'Fixture Song',
		levelAuthorName = 'Fixture Mapper',
		environmentName = 'DefaultEnvironment',
		noteCount = 40,
		difficulty = 'Expert'
	} = options;
	const info = {
		_version: '2.0.0',
		_songName: songName,
		_songSubName: '',
		_songAuthorName: 'Fixture Artist',
		_levelAuthorName: levelAuthorName,
		_beatsPerMinute: 120,
		_songFilename: 'song.egg',
		_coverImageFilename: 'cover.png',
		_environmentName: environmentName,
		_difficultyBeatmapSets: [
			{
				_beatmapCharacteristicName: 'Standard',
				_difficultyBeatmaps: [
					{
						_difficulty: difficulty,
						_difficultyRank: 7,
						_beatmapFilename: 'Chart.dat',
						_noteJumpMovementSpeed: 16,
						_noteJumpStartBeatOffset: 0
					}
				]
			}
		]
	};
	const notes = Array.from({ length: noteCount }, (_, index) => ({
		_time: index,
		_lineIndex: index % 4,
		_lineLayer: 0,
		_type: index % 2,
		_cutDirection: 1
	}));
	const chart = { _version: '2.0.0', _notes: notes, _obstacles: [], _events: [] };
	return {
		'Info.dat': strToU8(JSON.stringify(info)),
		'Chart.dat': strToU8(JSON.stringify(chart))
	};
}

/** The zip of a level with a cover and a song of half a minute, another one for every name of a song. */
export function createLevelUpload(options: FixtureOptions = {}): Uint8Array {
	const { songName = 'Fixture Song', song = makeSong(songName) } = options;
	return zipSync({ ...levelFiles(options), 'song.egg': song, 'cover.png': tinyPng() });
}
