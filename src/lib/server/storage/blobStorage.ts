import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

/** Files addressed by the hash of their content. */
export interface BlobStorage {
	put(content: Uint8Array): Promise<string>;
	get(hash: string): Promise<Uint8Array | undefined>;
	remove(hash: string): Promise<void>;
}

export function isContentHash(value: string): boolean {
	return /^[0-9a-f]{64}$/.test(value);
}

export function hashContent(content: Uint8Array): string {
	return createHash('sha256').update(content).digest('hex');
}

function isMissingFile(error: unknown): boolean {
	return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

export function createFileStorage(directory: string): BlobStorage {
	function pathOf(hash: string): string {
		if (!isContentHash(hash)) throw new Error('Not a content hash');
		return join(directory, hash.slice(0, 2), hash);
	}
	return {
		async put(content) {
			const hash = hashContent(content);
			const path = pathOf(hash);
			await mkdir(dirname(path), { recursive: true });
			const temporaryPath = `${path}.${randomUUID()}.tmp`;
			await writeFile(temporaryPath, content);
			await rename(temporaryPath, path);
			return hash;
		},
		async get(hash) {
			try {
				return await readFile(pathOf(hash));
			} catch (error) {
				if (isMissingFile(error)) return undefined;
				throw error;
			}
		},
		async remove(hash) {
			await rm(pathOf(hash), { force: true });
		}
	};
}
