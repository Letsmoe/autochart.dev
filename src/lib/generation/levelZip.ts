/** Packs the files the generator wrote, with the song's name and artist as the visitor gave them. */
import { zipSync, type Zippable } from 'fflate';
import type { GenerationOptions } from './types';

function renamed(info: Uint8Array, options: GenerationOptions): Uint8Array {
	const content = JSON.parse(new TextDecoder().decode(info)) as Record<string, unknown>;
	if (options.songName) {
		content._songName = options.songName;
	}
	if (options.songAuthorName) {
		content._songAuthorName = options.songAuthorName;
	}
	return new TextEncoder().encode(JSON.stringify(content));
}

export function levelZip(
	files: Map<string, Uint8Array>,
	options: GenerationOptions
): Uint8Array<ArrayBuffer> {
	const entries: Zippable = {};
	for (const [name, bytes] of files) {
		// Sound and pictures are compressed already.
		let level: 0 | 6 = 0;
		if (name.endsWith('.dat')) {
			level = 6;
		}
		entries[name] = [bytes, { level }];
	}
	const info = files.get('Info.dat');
	if (info) {
		entries['Info.dat'] = [renamed(info, options), { level: 6 }];
	}
	return zipSync(entries);
}
