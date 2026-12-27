/** Uploaded files in a private Cloudflare R2 bucket, through its S3 interface. */
import { AwsClient } from 'aws4fetch';
import { hashContent, isContentHash, type BlobStorage } from './blobStorage';

export interface R2Settings {
	/** `https://<account>.r2.cloudflarestorage.com`, with `.eu` after the account for an EU bucket. */
	endpoint: string;
	bucket: string;
	accessKeyId: string;
	secretAccessKey: string;
}

const retries = 3;
/** Covers all tries of a request, with the transfer of the largest level. */
const timeoutMilliseconds = 60_000;

export function createR2Storage(settings: R2Settings): BlobStorage {
	const { endpoint, bucket, accessKeyId, secretAccessKey } = settings;
	const client = new AwsClient({
		service: 's3',
		region: 'auto',
		accessKeyId,
		secretAccessKey,
		retries
	});

	function send(hash: string, init: RequestInit): Promise<Response> {
		if (!isContentHash(hash)) throw new Error('Not a content hash');
		return client.fetch(`${endpoint}/${bucket}/${hash}`, {
			...init,
			signal: AbortSignal.timeout(timeoutMilliseconds)
		});
	}

	async function assertSucceeded(response: Response, action: string): Promise<void> {
		if (response.ok) return;
		throw new Error(`R2 could not ${action} (${response.status}): ${await response.text()}`);
	}

	return {
		async put(content) {
			const hash = hashContent(content);
			const response = await send(hash, {
				method: 'PUT',
				body: new Uint8Array(content),
				// R2 refuses a file that does not arrive intact
				headers: { 'X-Amz-Content-Sha256': hash }
			});
			await assertSucceeded(response, 'store a file');
			return hash;
		},
		async get(hash) {
			const response = await send(hash, { method: 'GET' });
			if (response.status === 404) {
				await response.body?.cancel();
				return undefined;
			}
			await assertSucceeded(response, 'read a file');
			return new Uint8Array(await response.arrayBuffer());
		},
		async remove(hash) {
			await assertSucceeded(await send(hash, { method: 'DELETE' }), 'delete a file');
		}
	};
}
