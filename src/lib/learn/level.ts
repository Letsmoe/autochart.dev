/** A level around a lesson's song and beatmap, as the editor and the 3D view take it. */
import { emptyBeatmap, type Beatmap, type Level } from '#lib/level/index.ts';
import { defaultEnvironment } from '#lib/level/info.ts';
import { songs, type SongId } from './songs.ts';

const songFileName = 'song.egg';

export function lessonLevel(
	id: SongId,
	audio: Uint8Array,
	beatmap: Beatmap = emptyBeatmap()
): Level {
	const { title, beatsPerMinute } = songs[id];
	return {
		info: {
			songName: title,
			songSubName: '',
			songAuthorName: 'AutoChart',
			levelAuthorName: '',
			beatsPerMinute,
			previewStartTime: 0,
			previewDuration: 10,
			songFileName,
			coverFileName: 'cover.png',
			environmentName: defaultEnvironment,
			allDirectionsEnvironmentName: 'GlassDesertEnvironment',
			environmentNames: [defaultEnvironment],
			colorSchemes: [],
			songTimeOffset: 0,
			shuffle: 0,
			shufflePeriod: 0.5,
			unknown: {}
		},
		difficulties: [
			{
				characteristic: 'Standard',
				name: 'Normal',
				noteJumpSpeed: 12,
				noteJumpOffset: 0,
				environmentIndex: 0,
				colorSchemeIndex: -1,
				fileName: 'NormalStandard.dat',
				unknown: {},
				beatmap
			}
		],
		files: new Map([[songFileName, audio]])
	};
}
