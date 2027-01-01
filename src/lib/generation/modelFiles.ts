/** The generator's files: downloaded once, kept in the Cache API and checked against their hashes. */

const directory = '/generation/';
const cacheName = 'autochart-generator';

export interface ListedFile {
	name: string;
	bytes: number;
	sha256: string;
}

/** Only needed for turning the player, so a first generation does not download them. */
export const turningModels = ['turning_frames_int8.onnx', 'turning_steps_int8.onnx'];

export async function listFiles(): Promise<ListedFile[]> {
	const response = await fetch(`${directory}files.json`, { cache: 'no-cache' });
	if (!response.ok) {
		throw new Error('The level generator is not available on this server.');
	}
	const list = (await response.json()) as { files: ListedFile[] };
	return list.files;
}

export function addressOf(file: ListedFile): string {
	return `${directory}${file.name}?v=${file.sha256.slice(0, 16)}`;
}

async function hashOf(bytes: ArrayBuffer): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', bytes);
	return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Missing outside secure contexts, and in some private windows. */
async function openCache(): Promise<Cache | undefined> {
	try {
		return await caches.open(cacheName);
	} catch {
		return undefined;
	}
}

async function readBody(
	response: Response,
	onBytes: (count: number) => void
): Promise<ArrayBuffer> {
	if (!response.body) {
		return response.arrayBuffer();
	}
	const counter = new TransformStream<Uint8Array, Uint8Array>({
		transform(chunk, controller) {
			onBytes(chunk.byteLength);
			controller.enqueue(chunk);
		}
	});
	return new Response(response.body.pipeThrough(counter)).arrayBuffer();
}

async function download(file: ListedFile, onBytes: (count: number) => void): Promise<ArrayBuffer> {
	const response = await fetch(addressOf(file));
	if (!response.ok) {
		throw new Error(`The model could not be downloaded (status ${response.status}).`);
	}
	const bytes = await readBody(response, onBytes);
	if ((await hashOf(bytes)) !== file.sha256) {
		throw new Error('A downloaded model file is damaged. Reload the page and try again.');
	}
	return bytes;
}

/** A full disk or a tight quota only means downloading again next time. */
async function keep(cache: Cache | undefined, file: ListedFile, bytes: ArrayBuffer): Promise<void> {
	try {
		await cache?.put(addressOf(file), new Response(bytes));
	} catch (failure) {
		console.warn('The model file could not be kept', failure);
	}
}

async function cachedBytes(
	cache: Cache | undefined,
	file: ListedFile
): Promise<ArrayBuffer | undefined> {
	const response = await cache?.match(addressOf(file));
	if (!response) {
		return undefined;
	}
	const bytes = await response.arrayBuffer();
	if ((await hashOf(bytes)) !== file.sha256) {
		return undefined;
	}
	return bytes;
}

async function dropOutdated(cache: Cache | undefined, files: ListedFile[]): Promise<void> {
	if (!cache) {
		return;
	}
	const current = new Set(files.map((file) => new URL(addressOf(file), location.origin).href));
	const outdated = (await cache.keys()).filter((request) => !current.has(request.url));
	await Promise.all(outdated.map((request) => cache.delete(request)));
}

/** Those `isWanted` turns down stay in the cache if they are there. */
export async function loadFiles(
	listed: ListedFile[],
	isWanted: (name: string) => boolean,
	onProgress: (fraction: number) => void
): Promise<Map<string, ArrayBuffer>> {
	const cache = await openCache();
	await dropOutdated(cache, listed);
	const files = listed.filter(({ name }) => isWanted(name));
	const loaded = new Map<string, ArrayBuffer>();
	const totalBytes = files.reduce((sum, file) => sum + file.bytes, 0);
	let doneBytes = 0;
	for (const file of files) {
		let bytes = await cachedBytes(cache, file);
		if (bytes) {
			doneBytes += file.bytes;
		} else {
			bytes = await download(file, (count) => {
				doneBytes += count;
				onProgress(doneBytes / totalBytes);
			});
			await keep(cache, file, bytes);
		}
		loaded.set(file.name, bytes);
	}
	return loaded;
}
