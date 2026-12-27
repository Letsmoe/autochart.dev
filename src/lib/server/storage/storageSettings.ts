/** Where uploaded files go: a Cloudflare R2 bucket, or a folder for development and tests. */
import { createFileStorage, type BlobStorage } from './blobStorage';
import { createR2Storage, type R2Settings } from './r2Storage';

export type StorageSettings = { r2: R2Settings } | { directory: string };

type Environment = Record<string, string | undefined>;

const developmentDirectory = 'data';

function readR2Settings(environment: Environment): R2Settings | undefined {
	const {
		R2_ENDPOINT: endpoint,
		R2_BUCKET: bucket,
		R2_ACCESS_KEY_ID: accessKeyId,
		R2_SECRET_ACCESS_KEY: secretAccessKey
	} = environment;
	if (!endpoint && !bucket && !accessKeyId && !secretAccessKey) return undefined;
	if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
		throw new Error(
			'R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY have to be set together'
		);
	}
	if (!URL.canParse(endpoint)) throw new Error('R2_ENDPOINT has to be a web address');
	return { endpoint: endpoint.replace(/\/+$/, ''), bucket, accessKeyId, secretAccessKey };
}

export function readStorageSettings(environment: Environment): StorageSettings {
	const r2 = readR2Settings(environment);
	if (r2) return { r2 };
	const directory = environment.DATA_DIRECTORY;
	if (directory) return { directory };
	if (environment.NODE_ENV === 'production') {
		throw new Error('Uploaded files need a place: set the R2_* variables, or DATA_DIRECTORY');
	}
	return { directory: developmentDirectory };
}

export function createStorage(settings: StorageSettings): BlobStorage {
	if ('r2' in settings) return createR2Storage(settings.r2);
	return createFileStorage(settings.directory);
}
