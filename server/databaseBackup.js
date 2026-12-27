import { AwsClient } from 'aws4fetch';
import { Surreal } from 'surrealdb';

/**
 * @typedef {object} BackupBucket
 * @property {string} endpoint `https://<account>.eu.r2.cloudflarestorage.com`
 * @property {string} bucket
 * @property {string} accessKeyId
 * @property {string} secretAccessKey
 */

/** In UTC, when the fewest people are on the site. */
const nightlyHour = 3;
const exportTimeoutMilliseconds = 10 * 60_000;
const uploadTimeoutMilliseconds = 10 * 60_000;

/**
 * The schema and all records as gzipped SurrealQL. Database users are left out:
 * `prepareDatabase.js` creates the app's.
 * @param {import('./databaseUser.js').DatabaseSettings} settings
 * @returns {Promise<Uint8Array<ArrayBuffer>>}
 */
export async function exportDatabase(settings) {
	const { url, namespace, database, username, password } = settings;
	const surreal = new Surreal();
	await surreal.connect(url, {
		namespace,
		database,
		authentication: { namespace, database, username, password }
	});
	try {
		const response = await surreal
			.export({ users: false })
			.requestTimeout(exportTimeoutMilliseconds)
			.raw();
		if (!response.ok || !response.body) {
			throw new Error(`The database could not be exported (${response.status})`);
		}
		const compressed = response.body.pipeThrough(new CompressionStream('gzip'));
		return new Uint8Array(await new Response(compressed).arrayBuffer());
	} finally {
		await surreal.close();
	}
}

/** @param {Date} time */
export function backupName(time) {
	return `database-${time.toISOString().replaceAll(':', '-')}.surql.gz`;
}

/**
 * Milliseconds until the next nightly backup.
 * @param {Date} now
 */
export function untilNight(now) {
	const next = new Date(now);
	next.setUTCHours(nightlyHour, 0, 0, 0);
	if (next <= now) next.setUTCDate(next.getUTCDate() + 1);
	return next.getTime() - now.getTime();
}

/**
 * @param {BackupBucket} target
 * @param {string} name
 * @param {Uint8Array<ArrayBuffer>} content
 */
export async function storeBackup(target, name, content) {
	const { endpoint, bucket, accessKeyId, secretAccessKey } = target;
	const client = new AwsClient({ service: 's3', region: 'auto', accessKeyId, secretAccessKey });
	const response = await client.fetch(`${endpoint}/${bucket}/${name}`, {
		method: 'PUT',
		body: content,
		signal: AbortSignal.timeout(uploadTimeoutMilliseconds)
	});
	if (response.ok) return;
	throw new Error(`The backup could not be stored (${response.status}): ${await response.text()}`);
}
