/** Mails and cache purges are queued in the database, so a failed attempt is retried, also after a restart. */
import { RecordId, surql, type BoundQuery, type Surreal } from 'surrealdb';
import { queryRows } from '#lib/server/db/client.ts';
import type { Mailer } from '#lib/server/mail/mailer.ts';
import type { MailContent } from '#lib/server/mail/templates.ts';
import { createLock } from '#lib/server/storage/lock.ts';
import type { Purger } from './cloudflare';

interface MailJob {
	recipient: string;
	content: MailContent;
}

interface Job {
	id: RecordId;
	kind: 'mail' | 'purge';
	payload: Partial<MailJob> & { files?: string[] };
}

interface Recipients {
	mailer: Mailer;
	purger: Purger;
	/** Public address of the site, under which files are cached. */
	origin: string;
}

/** After so many failures a job is given up. */
export const attemptLimit = 200;

function fileAddresses(origin: string, job: Job): string[] {
	const files = job.payload.files || [];
	return files.map((file) => `${origin}/api/files/${file}`);
}

/** A second mail with the same key is ignored. */
export function queueMail(
	key: string,
	recipient: string,
	content: MailContent,
	now: Date
): BoundQuery {
	const record = {
		id: new RecordId('outbox', key),
		kind: 'mail',
		payload: { recipient, content },
		createdAt: now
	};
	return surql`INSERT IGNORE INTO outbox ${record}`;
}

/**
 * Sends what is queued. A job that succeeded is never repeated; if the server stops between sending
 * and recording it, that one is sent again. The database queues the purges itself, see the
 * migration `0002_file_purges`.
 */
export function createOutbox(surreal: Surreal, { mailer, purger, origin }: Recipients) {
	const withLock = createLock();

	async function run(job: Job) {
		if (job.kind === 'purge') return purger.purge(fileAddresses(origin, job));
		const { recipient, content } = job.payload as MailJob;
		return mailer.deliver(recipient, content);
	}

	async function attempt(job: Job, now: Date) {
		try {
			await run(job);
			// Mail texts hold links and personal data, which are not needed any more
			await surreal.query(surql`UPDATE ${job.id} SET doneAt = ${now}, payload = {}`);
		} catch (error) {
			console.error(`The ${job.kind} job failed`, error);
			await surreal.query(surql`UPDATE ${job.id} SET attempts += 1`);
		}
	}

	return function deliver(now: Date): Promise<void> {
		return withLock(async () => {
			const jobs = await queryRows<Job>(
				surreal,
				surql`SELECT * FROM outbox WHERE doneAt = NONE AND attempts < ${attemptLimit}
					ORDER BY createdAt ASC LIMIT 100`
			);
			for (const job of jobs) {
				await attempt(job, now);
			}
		});
	};
}
