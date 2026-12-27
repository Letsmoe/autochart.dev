import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hashContent, type BlobStorage } from '#lib/server/storage/blobStorage.ts';
import { createR2Storage } from '#lib/server/storage/r2Storage.ts';
import { readStorageSettings } from '#lib/server/storage/storageSettings.ts';
import { startFakeBucket } from '../support/fakeBucket';

const content = new TextEncoder().encode('content');
const hash = hashContent(content);

describe('R2 storage', () => {
	let bucket: Awaited<ReturnType<typeof startFakeBucket>>;
	let storage: BlobStorage;

	beforeAll(async () => {
		bucket = await startFakeBucket();
		storage = createR2Storage({
			endpoint: bucket.endpoint,
			bucket: 'levels',
			accessKeyId: 'key',
			secretAccessKey: 'secret'
		});
	});
	afterAll(() => bucket.stop());
	beforeEach(() => {
		bucket.requests.length = 0;
	});

	it('stores, reads and deletes a file under the hash of its content', async () => {
		expect(await storage.put(content)).toBe(hash);
		expect([...bucket.files.keys()]).toEqual([`/levels/${hash}`]);
		expect(await storage.get(hash)).toEqual(content);

		await storage.remove(hash);
		expect(await storage.get(hash)).toBeUndefined();
	});

	it('signs requests and names the hash the content has to have', async () => {
		await storage.put(content);

		const { headers } = bucket.requests[0];
		expect(headers.authorization).toContain('/auto/s3/aws4_request');
		expect(headers['x-amz-content-sha256']).toBe(hash);
		expect(headers['content-length']).toBe(String(content.length));
	});

	it('tries again when R2 is busy', async () => {
		bucket.failWith(503, 429);

		expect(await storage.put(content)).toBe(hash);
		expect(bucket.requests).toHaveLength(3);
	});

	it('reports what R2 refuses', async () => {
		bucket.failWith(403);
		await expect(storage.put(content)).rejects.toThrow('403');
		bucket.failWith(403);
		await expect(storage.get(hash)).rejects.toThrow('403');
		bucket.failWith(404);
		await expect(storage.remove(hash)).rejects.toThrow('404');
	});

	it('refuses anything but a hash as an address', async () => {
		await expect(async () => storage.get('../other-bucket/file')).rejects.toThrow('hash');
		expect(bucket.requests).toEqual([]);
	});
});

describe('the place for uploaded files', () => {
	const r2Environment = {
		R2_ENDPOINT: 'https://account.eu.r2.cloudflarestorage.com/',
		R2_BUCKET: 'levels',
		R2_ACCESS_KEY_ID: 'key',
		R2_SECRET_ACCESS_KEY: 'secret'
	};

	it('is the bucket once it is set, even beside a folder', () => {
		expect(readStorageSettings({ ...r2Environment, DATA_DIRECTORY: 'data' })).toEqual({
			r2: {
				endpoint: 'https://account.eu.r2.cloudflarestorage.com',
				bucket: 'levels',
				accessKeyId: 'key',
				secretAccessKey: 'secret'
			}
		});
	});

	it('is refused when the bucket is only half set', () => {
		const incomplete = { ...r2Environment, R2_SECRET_ACCESS_KEY: '', DATA_DIRECTORY: 'data' };
		expect(() => readStorageSettings(incomplete)).toThrow('R2_SECRET_ACCESS_KEY');
	});

	it('has to be named in production', () => {
		expect(readStorageSettings({})).toEqual({ directory: 'data' });
		expect(() => readStorageSettings({ NODE_ENV: 'production' })).toThrow('R2_');
	});
});
