import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFileStorage, hashContent } from '#lib/server/storage/blobStorage.ts';

let directory: string;

beforeAll(async () => {
	directory = await mkdtemp(join(tmpdir(), 'autochart-storage-'));
});
afterAll(() => rm(directory, { recursive: true, force: true }));

describe('file storage', () => {
	it('addresses files by their content', async () => {
		const storage = createFileStorage(directory);
		const content = new TextEncoder().encode('content');
		const hash = await storage.put(content);

		expect(hash).toBe(hashContent(content));
		expect(new Uint8Array((await storage.get(hash)) as Uint8Array)).toEqual(content);
		await storage.remove(hash);
		expect(await storage.get(hash)).toBeUndefined();
	});

	it('refuses anything but a hash as an address', async () => {
		await expect(createFileStorage(directory).get('../../etc/passwd')).rejects.toThrow('hash');
	});
});
