/**
 * The songs of the levels that are being watched. Many people ask for the same song within a moment, so it is
 * read once and sent to all of them from the same memory.
 */
import { fileHeaders } from '#lib/server/levels/fileResponse.ts';

const mostSongs = 5;
const keptMilliseconds = 60_000;
const partBytes = 256 * 1024;

type Song = Uint8Array | undefined;

export class SongCache {
	private readonly songs = new Map<string, Promise<Song>>();

	/** `load` is only called if the song is not at hand. */
	get(hash: string, load: () => Promise<Song>): Promise<Song> {
		const known = this.songs.get(hash);
		if (known) return known;
		const loading = load();
		this.songs.set(hash, loading);
		const [oldest] = this.songs.keys();
		if (this.songs.size > mostSongs) this.songs.delete(oldest);
		const forget = () => {
			if (this.songs.get(hash) === loading) this.songs.delete(hash);
		};
		loading.catch(forget);
		setTimeout(forget, keptMilliseconds).unref();
		return loading;
	}
}

/** Sends a song bit by bit as the browser takes it, because `Response` would copy it for each one. */
export function songResponse(song: Uint8Array): Response {
	let sent = 0;
	const stream = new ReadableStream<Uint8Array>({
		pull(controller) {
			controller.enqueue(song.subarray(sent, sent + partBytes));
			sent += partBytes;
			if (sent >= song.length) controller.close();
		}
	});
	return new Response(stream, {
		headers: fileHeaders('audio/ogg', song.length, { 'Cache-Control': 'private, no-store' })
	});
}
