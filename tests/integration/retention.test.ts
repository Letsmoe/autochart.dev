import { surql } from 'surrealdb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryRows } from '#lib/server/db/client.ts';
import { levelRecord } from '#lib/server/levels/levelRecords.ts';
import { removeOldRecords } from '#lib/server/retention.ts';
import {
	claim,
	claimant,
	counterNotice,
	createTakedownWorld,
	type TakedownWorld
} from '../support/takedownWorld';

let world: TakedownWorld;
let uploader: SessionUser;

beforeEach(async () => {
	world = await createTakedownWorld();
	uploader = await world.createUser('maker');
});

afterEach(async () => {
	await world.close();
});

/** Everything the takedown process has stored, as text to search in. */
async function storedText(): Promise<string> {
	const notices = await queryRows(world.surreal, surql`SELECT * FROM takedownNotice`);
	const log = await queryRows(world.surreal, surql`SELECT * FROM takedownLog`);
	const complaints = await queryRows(world.surreal, surql`SELECT * FROM takedownComplaint`);
	return JSON.stringify([notices, log, complaints]);
}

async function runAt(time: string) {
	world.setTime(time);
	await world.takedowns.runJob();
}

describe('old notices', () => {
	it('go after thirty days when nobody confirmed them', async () => {
		const levelId = await world.publish(uploader);
		await world.takedowns.submit({ levelId, claimant: claimant(), claim });

		await runAt('2030-02-05T12:00:00Z');
		expect(await storedText()).toContain('holder@example.org');
		await runAt('2030-02-06T12:00:01Z');
		expect(await storedText()).toBe('[[],[],[]]');
	});

	it('go three years after their last step', async () => {
		const levelId = await world.publish(uploader);
		await world.report(levelId);
		world.setTime('2030-02-01T12:00:00Z');
		await world.takedowns.withdraw(await world.mailedToken('holder@example.org', 'claimant'));

		await runAt('2033-01-31T12:00:00Z');
		expect(await storedText()).toContain('holder@example.org');
		await runAt('2033-02-01T12:00:01Z');
		expect(await storedText()).toBe('[[],[],[]]');
	});

	it('lose their personal data but still block the song when the level stays down', async () => {
		const levelId = await world.publish(uploader);
		const noticeId = await world.report(levelId);
		await runAt('2030-08-01T12:00:00Z');
		await runAt('2033-08-01T12:00:01Z');
		await world.takedowns.runJob();

		const text = await storedText();
		for (const detail of ['holder@example.org', 'Example Road', 'Rights Holder', '198.51.100.1']) {
			expect(text).not.toContain(detail);
		}
		expect(await world.notice(noticeId)).toMatchObject({ status: 'upheld' });
		await expect(world.publish(uploader)).rejects.toMatchObject({ status: 451 });
		await world.takedowns.operatorReject(noticeId, 'Admin');
		await expect(world.publish(uploader)).resolves.toBeTruthy();
	});

	it('stay while a court action was reported', async () => {
		const levelId = await world.publish(uploader);
		await world.report(levelId);
		await world.takedowns.counter(
			await world.mailedToken(uploader.email, 'uploader'),
			counterNotice
		);
		const token = await world.mailedToken('holder@example.org', 'claimant');
		await world.takedowns.reportCourtAction(token, 'Filed at the district court');

		await runAt('2040-01-01T12:00:00Z');
		expect(await storedText()).toContain('Filed at the district court');
	});
});

describe('other records', () => {
	const now = new Date('2030-01-07T12:00:00Z');
	const old = new Date('2027-01-07T11:59:59Z');
	const recent = new Date('2027-01-08T12:00:00Z');

	async function countOf(table: string): Promise<number> {
		const rows = await queryRows(world.surreal, surql`SELECT * FROM type::table(${table})`);
		return rows.length;
	}

	it('go once they are too old, the others stay', async () => {
		for (const createdAt of [old, recent]) {
			const entry = { actorId: 'a', actorName: 'Admin', action: 'x', targetId: 't' };
			const log = { ...entry, targetLabel: '', note: '', createdAt };
			const strike = { userId: 'a', reason: 'Spam', givenBy: 'b', createdAt };
			await world.surreal.query(surql`CREATE moderationLog CONTENT ${log}`);
			await world.surreal.query(surql`CREATE strike CONTENT ${strike}`);
		}
		for (const seconds of [-1, 60]) {
			const expiresAt = new Date(now.getTime() + seconds * 1000);
			const dates = { expiresAt, createdAt: old, updatedAt: old };
			const session = { userId: 'a', token: `token${seconds}`, ...dates };
			await world.surreal.query(surql`CREATE session CONTENT ${session}`);
			const verification = { identifier: 'a', value: 'b', ...dates };
			await world.surreal.query(surql`CREATE verification CONTENT ${verification}`);
		}
		for (const hours of [1, 25]) {
			const lastRequest = now.getTime() - hours * 3_600_000;
			const counter = { key: `${hours}`, count: 1, lastRequest };
			await world.surreal.query(surql`CREATE rateLimit CONTENT ${counter}`);
		}

		await removeOldRecords(world.surreal, now, 3);

		for (const table of ['moderationLog', 'strike', 'session', 'verification', 'rateLimit']) {
			expect([table, await countOf(table)]).toEqual([table, 1]);
		}
	});

	it('of reports and mails only go when they are settled', async () => {
		const levelId = await world.publish(uploader);
		const level = await world.level(levelId);
		const report = { levelTitle: level?.title, reason: 'spam', details: '', createdAt: old };
		const reports = [
			{ ...report, status: 'open' },
			{ ...report, status: 'resolved', resolvedAt: old }
		];
		for (const content of reports) {
			const stored = { ...content, level: levelRecord(levelId) };
			await world.surreal.query(surql`CREATE report CONTENT ${stored}`);
		}
		const mail = { kind: 'mail', payload: {}, createdAt: old };
		for (const content of [mail, { ...mail, doneAt: old }, { ...mail, attempts: 200 }]) {
			await world.surreal.query(surql`CREATE outbox CONTENT ${content}`);
		}

		await removeOldRecords(world.surreal, now, 3);

		expect(await countOf('report')).toBe(1);
		expect(await countOf('outbox')).toBe(1);
	});
});
