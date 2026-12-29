import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { surql } from 'surrealdb';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { findLevel, userRecord } from '#lib/server/levels/levelRecords.ts';
import { LevelService } from '#lib/server/levels/levelService.ts';
import type { MailContent } from '#lib/server/mail/templates.ts';
import { SaberService } from '#lib/server/sabers/saberService.ts';
import { createFileStorage } from '#lib/server/storage/blobStorage.ts';
import { createOutbox } from '#lib/server/takedowns/outbox.ts';
import { readTakedownRules } from '#lib/server/takedowns/rules.ts';
import { TakedownService } from '#lib/server/takedowns/service.ts';
import { Staydown } from '#lib/server/takedowns/staydown.ts';
import { defaultTexts } from '#lib/server/takedowns/texts.ts';
import type { SubjectReference } from '#lib/server/takedowns/subjects.ts';
import type { Claim, Claimant, SubjectKind } from '#lib/server/takedowns/types.ts';
import { createLevelUpload, ownSong, type FixtureOptions } from './levelFixture';
import { createSharing } from './sharing';
import { createTestDatabase } from './testDatabase';

export const siteAddress = 'https://levels.example.org';
export const operatorEmail = 'operator@example.org';

export interface SentMail extends MailContent {
	recipient: string;
}

export const claim: Claim = {
	actingFor: 'owner',
	work: 'The song “Fixture Song”',
	workReference: '',
	reason: 'Used without a licence',
	signature: 'Rights Holder'
};

export const counterNotice = {
	name: 'Level Maker',
	address: '1 Example Road, Sampletown',
	phone: '+00 000 000',
	explanation: 'This is my own recording.',
	signature: 'Level Maker'
};

export function claimant(email = 'holder@example.org', clientAddress = '198.51.100.1'): Claimant {
	return {
		name: 'Rights Holder',
		organisation: '',
		address: '2 Example Road, Sampletown',
		country: 'Germany',
		email,
		phone: '',
		clientAddress
	};
}

/** The takedown process on a fresh database, with a clock the test moves. */
export async function createTakedownWorld() {
	const { surreal, remove } = await createTestDatabase();
	await runMigrations(surreal);
	const directory = await mkdtemp(join(tmpdir(), 'autochart-takedown-'));
	// A Monday
	let now = new Date('2030-01-07T12:00:00Z');
	const clock = () => new Date(now);
	const mails: SentMail[] = [];
	const purged: string[] = [];
	const storage = createFileStorage(directory);
	const staydown = new Staydown(surreal, clock);
	const levels = new LevelService(surreal, storage, staydown);
	const sabers = new SaberService(surreal, storage, staydown);
	const sharing = createSharing(surreal, storage, levels);

	/** A second one stands for the server after a restart. */
	function startTakedowns(): TakedownService {
		const context = {
			surreal,
			clock,
			rules: readTakedownRules({}),
			texts: defaultTexts,
			origin: siteAddress,
			secret: 'test-secret-that-is-long-enough-for-the-check',
			operatorEmail,
			purgeFiles: ({ kind, id }: SubjectReference) => {
				if (kind === 'level') return levels.purgeFiles(id);
				if (kind === 'openLevel') return sharing.open.purgeFiles(id);
				return sabers.purgeFiles(id);
			},
			afterChange: () => sharing.open.closeForbidden()
		};
		const mailer = {
			send: () => {},
			deliver: (recipient: string, content: MailContent) => {
				mails.push({ recipient, ...content });
				return Promise.resolve();
			}
		};
		const purger = {
			purge: (urls: string[]) => {
				purged.push(...urls);
				return Promise.resolve();
			}
		};
		return new TakedownService(
			context,
			createOutbox(surreal, { mailer, purger, origin: siteAddress })
		);
	}

	async function createUser(name: string, role = 'user'): Promise<SessionUser> {
		const id = `${name}${crypto.randomUUID().slice(0, 8)}`;
		const user = { name, email: `${id}@example.org`, role, emailVerified: true };
		const stored = { ...user, createdAt: new Date(), updatedAt: new Date() };
		await surreal.query(surql`CREATE ${userRecord(id)} CONTENT ${stored}`);
		return { ...user, id, suspended: false };
	}

	function publish(owner: SessionUser, options: FixtureOptions = {}) {
		const details = {
			title: options.songName || 'Fixture Song',
			description: '',
			tags: [],
			visibility: 'public' as const,
			...ownSong
		};
		return levels.publish(owner, details, createLevelUpload(options));
	}

	const takedowns = startTakedowns();

	/** The token in the newest link with a role that went to an address. */
	async function mailedToken(recipient: string, role: string): Promise<string> {
		await takedowns.runJob();
		const pattern = new RegExp(`/takedowns/([a-z0-9]+\\.${role}\\.[\\w-]+)`);
		const mail = mails.findLast((sent) => sent.recipient === recipient && pattern.test(sent.text));
		const token = mail?.text.match(pattern)?.[1];
		if (!token) throw new Error(`No ${role} link went to ${recipient}`);
		return token;
	}

	/** Sends a notice and follows the confirmation link. */
	async function report(
		levelId: string,
		sender = claimant(),
		subjectKind: SubjectKind = 'level'
	): Promise<string> {
		const noticeId = await takedowns.submit({ subjectKind, levelId, claimant: sender, claim });
		await takedowns.confirm(await mailedToken(sender.email, 'confirm'));
		return noticeId;
	}

	async function notice(noticeId: string) {
		const queue = await takedowns.queue();
		const found = queue.notices.find((candidate) => candidate.id === noticeId);
		if (!found) throw new Error('There is no such notice');
		return found;
	}

	async function close() {
		await takedowns.runJob();
		await remove();
		await rm(directory, { recursive: true, force: true });
	}

	return {
		surreal,
		storage,
		levels,
		sabers,
		sharing,
		takedowns,
		startTakedowns,
		mails,
		purged,
		createUser,
		publish,
		mailedToken,
		report,
		notice,
		level: (id: string) => findLevel(surreal, id),
		setTime: (time: string) => (now = new Date(time)),
		close
	};
}

export type TakedownWorld = Awaited<ReturnType<typeof createTakedownWorld>>;
