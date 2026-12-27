/** Adds a song to a level that came without one, as some zips do. */
import { generateLevel, type GenerationHooks } from '#lib/generation/index.ts';
import { readLevel, type Level } from '#lib/level/index.ts';
import { withoutSongTags } from '#lib/level/oggTags.ts';
import { songOf } from '#lib/preview/levelChoice.ts';

const songFileName = 'song.egg';

/** The game takes Ogg Vorbis only. The generator writes it along with every level, so a small one is made. */
async function convertedSong(file: File, hooks: GenerationHooks): Promise<Uint8Array> {
	const options = {
		difficulties: ['Easy'],
		lights: false,
		extras: { arcs: false, chains: false, bombs: false, walls: false }
	};
	const { archive } = await generateLevel(file, options, hooks);
	const song = songOf(await readLevel(archive, { dropOtherFiles: true }));
	if (song === undefined) throw new Error('The song could not be converted.');
	return song;
}

export async function withSong(level: Level, file: File, hooks: GenerationHooks): Promise<Level> {
	let song = withoutSongTags(new Uint8Array(await file.arrayBuffer()));
	if (song === undefined) song = await convertedSong(file, hooks);
	const files = new Map(level.files);
	files.set(songFileName, song);
	return { ...level, info: { ...level.info, songFileName }, files };
}
