import { surql } from 'surrealdb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readLevel } from '#lib/level/index.ts';
import { queryRows } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { findOwnCharts } from '#lib/server/levels/ownCharts.ts';
import { setLevelModeration } from '#lib/server/moderation/moderation.ts';
import { createLevelUpload, ownSong } from '../support/levelFixture';
import { alteredCopy, makeSong } from '../support/songs';
import {
	claim,
	claimant,
	counterNotice,
	createTakedownWorld,
	operatorEmail,
	siteAddress,
	type TakedownWorld
} from '../support/takedownWorld';
import type { SessionUser } from '#lib/server/auth/guards.ts';

const details = {
	title: 'Fixture Song',
	description: '',
	tags: [],
	visibility: 'public' as const,
	...ownSong
};

let world: TakedownWorld;
let uploader: SessionUser;

beforeEach(async () => {
	world = await createTakedownWorld();
	uploader = await world.createUser('maker');
});

afterEach(async () => {
	await world.close();
});

function mailsTo(recipient: string): string[] {
	return world.mails.filter((mail) => mail.recipient === recipient).map((mail) => mail.subject);
}

async function account(user: SessionUser) {
	const rows = await queryRows<{ suspended: boolean }>(
		world.surreal,
		surql`SELECT suspended FROM ${userRecord(user.id)}`
	);
	return rows[0];
}

describe("Cloudflare's copies", () => {
	async function purgedAfter(change: (levelId: string) => Promise<unknown>) {
		const levelId = await world.publish(uploader);
		await world.takedowns.runJob();
		expect(world.purged).toEqual([]);
		const level = await world.level(levelId);
		await change(levelId);
		await world.takedowns.runJob();
		expect(world.purged).toContain(`${siteAddress}/api/files/${level?.archiveHash}.zip`);
	}

	it('go when the level is deleted', () =>
		purgedAfter((levelId) => world.levels.delete(uploader, levelId)));

	it('go when the account is deleted', () =>
		purgedAfter(() => world.levels.removeUserContent(uploader.id)));

	it('go when a moderator hides the level', () =>
		purgedAfter((targetId) =>
			setLevelModeration(world.surreal, { admin: uploader, targetId, note: '' }, 'hidden')
		));

	it('go when the uploader is suspended', () =>
		purgedAfter(() =>
			world.takedowns.suspend({ admin: uploader, targetId: uploader.id, note: 'Spam' })
		));

	it('go when the uploader makes it a draft', () =>
		purgedAfter((levelId) =>
			world.levels.changeDetails(uploader, levelId, { ...details, visibility: 'draft' })
		));

	it('go when the files are replaced', () =>
		purgedAfter((levelId) =>
			world.levels.replace(
				uploader,
				levelId,
				details,
				createLevelUpload({ songName: 'Another Song' })
			)
		));

	it('stay when the level only gets a new description or a download', async () => {
		const levelId = await world.publish(uploader);
		await world.levels.changeDetails(uploader, levelId, { ...details, description: 'New' });
		await world.levels.countDownload(levelId);
		await world.takedowns.runJob();
		expect(world.purged).toEqual([]);
	});
});

describe('a notice', () => {
	it('does nothing until its sender confirms it, then takes the level down', async () => {
		const levelId = await world.publish(uploader);
		const noticeId = await world.takedowns.submit({ levelId, claimant: claimant(), claim });
		expect(await world.level(levelId)).toMatchObject({ takenDown: false });

		await world.takedowns.confirm(await world.mailedToken('holder@example.org', 'confirm'));
		await world.takedowns.runJob();

		expect(await world.level(levelId)).toMatchObject({ takenDown: true });
		expect(await world.notice(noticeId)).toMatchObject({ status: 'active' });
		expect(mailsTo(uploader.email)).toEqual(['Your level was taken down after a copyright notice']);
		expect(mailsTo('holder@example.org')).toHaveLength(2);
		expect(world.purged.map((url) => url.split('.').at(-1)).sort()).toEqual(['jpg', 'zip']);
		expect(world.purged.every((url) => url.startsWith(`${siteAddress}/api/files/`))).toBe(true);
		await expect(world.levels.ownedLevel(uploader, levelId)).rejects.toMatchObject({
			status: 403
		});
	});

	it('leaves the charts to their maker, without the song and the cover', async () => {
		const levelId = await world.publish(uploader);
		const stranger = await world.createUser('stranger');
		const chartsFor = (user: SessionUser | undefined) =>
			findOwnCharts(world.surreal, world.storage, user, levelId);
		expect(await chartsFor(uploader)).toBeUndefined();
		await world.report(levelId);

		const charts = await readLevel((await chartsFor(uploader)) || new Uint8Array());
		expect(charts.difficulties[0].beatmap.notes.length).toBeGreaterThan(0);
		expect(charts.files.size).toBe(0);
		expect(await chartsFor(stranger)).toBeUndefined();
		expect(await chartsFor(undefined)).toBeUndefined();

		await world.levels.purgeFiles(levelId);
		await expect(chartsFor(uploader)).rejects.toMatchObject({ status: 410 });
	});

	it('is known ahead of an upload, which gives no strike either', async () => {
		const levelId = await world.publish(uploader);
		const songHash = (await world.level(levelId))?.songHash || '';
		expect(await world.levels.isSongRefused(songHash)).toBe(false);
		await world.report(levelId);
		const other = await world.createUser('other');

		expect(await world.levels.isSongRefused(songHash)).toBe(true);
		expect(await world.levels.isSongRefused('0'.repeat(64))).toBe(false);
		for (let attempt = 0; attempt < 3; attempt += 1) {
			await expect(world.publish(other)).rejects.toMatchObject({ status: 451 });
		}
		await world.takedowns.runJob();
		expect(await account(other)).toEqual({ suspended: false });
	});

	it('expires when it is confirmed too late', async () => {
		const levelId = await world.publish(uploader);
		const noticeId = await world.takedowns.submit({ levelId, claimant: claimant(), claim });
		const token = await world.mailedToken('holder@example.org', 'confirm');

		world.setTime('2030-01-09T12:00:01Z');

		await expect(world.takedowns.confirm(token)).rejects.toMatchObject({ status: 409 });
		expect(await world.level(levelId)).toMatchObject({ takenDown: false });
		const rows = await queryRows(
			world.surreal,
			surql`SELECT VALUE status FROM takedownNotice WHERE record::id(id) = ${noticeId}`
		);
		expect(rows).toEqual(['expired']);
	});

	it('that nobody confirmed is shown to the operator, who can act on it', async () => {
		const levelId = await world.publish(uploader);
		const noticeId = await world.takedowns.submit({ levelId, claimant: claimant(), claim });
		world.setTime('2030-01-09T12:00:01Z');
		await world.takedowns.runJob();
		await world.takedowns.runJob();

		const mails = world.mails.filter((mail) => mail.recipient === operatorEmail);
		expect(mails).toHaveLength(1);
		expect(mails[0].text).toContain('did not confirm');
		expect(await world.notice(noticeId)).toMatchObject({ status: 'expired' });

		await world.takedowns.operatorTakeDown(noticeId, 'Admin');
		expect(await world.level(levelId)).toMatchObject({ takenDown: true });
	});

	it('does not accept a forged or borrowed link', async () => {
		const levelId = await world.publish(uploader);
		await world.report(levelId);
		const token = await world.mailedToken(uploader.email, 'uploader');

		await expect(world.takedowns.withdraw(token)).rejects.toMatchObject({ status: 403 });
		const forged = token.replace('.uploader.', '.claimant.');
		await expect(world.takedowns.withdraw(forged)).rejects.toMatchObject({ status: 404 });
	});

	it('returns the level when it is withdrawn', async () => {
		const levelId = await world.publish(uploader);
		const noticeId = await world.report(levelId);

		await world.takedowns.withdraw(await world.mailedToken('holder@example.org', 'claimant'));
		await world.takedowns.runJob();

		expect(await world.level(levelId)).toMatchObject({ takenDown: false });
		expect(await world.notice(noticeId)).toMatchObject({ status: 'withdrawn' });
		expect(mailsTo(uploader.email)).toContain('The level is restored');
		await expect(world.publish(uploader)).resolves.toBeTruthy();
	});
});

describe('a counter-notice', () => {
	async function countered() {
		const levelId = await world.publish(uploader);
		const noticeId = await world.report(levelId);
		const token = await world.mailedToken(uploader.email, 'uploader');
		await world.takedowns.counter(token, counterNotice);
		return { levelId, noticeId };
	}

	it('is passed on and brings the level back after ten business days', async () => {
		const { levelId, noticeId } = await countered();
		await world.takedowns.runJob();
		const forwarded = world.mails.findLast(
			(mail) => mail.subject === 'A counter-notice to your notice'
		);
		expect(forwarded?.text).toContain(counterNotice.address);
		expect(forwarded?.text).toContain('Under penalty of perjury');

		world.setTime('2030-01-21T12:00:00Z');
		await world.takedowns.runJob();
		expect(await world.level(levelId)).toMatchObject({ takenDown: true });

		world.setTime('2030-01-22T12:00:00Z');
		await world.takedowns.runJob();
		expect(await world.level(levelId)).toMatchObject({ takenDown: false, filesPurged: false });
		expect(await world.notice(noticeId)).toMatchObject({ status: 'restored' });
	});

	it('restores only once, also when the job runs again after a restart', async () => {
		await countered();
		world.setTime('2030-01-22T12:00:00Z');

		const restarted = world.startTakedowns();
		await restarted.runJob();
		await restarted.runJob();
		await world.startTakedowns().runJob();

		const restored = mailsTo(uploader.email).filter((subject) => subject.includes('restored'));
		expect(restored).toHaveLength(1);
	});

	it('leaves the level down when the sender reports a court action', async () => {
		const { levelId, noticeId } = await countered();
		const token = await world.mailedToken('holder@example.org', 'claimant');

		await world.takedowns.reportCourtAction(token, 'Filed at the district court');
		world.setTime('2030-03-01T12:00:00Z');
		await world.takedowns.runJob();

		expect(await world.level(levelId)).toMatchObject({ takenDown: true, filesPurged: false });
		expect(await world.notice(noticeId)).toMatchObject({ status: 'upheld' });
		expect(mailsTo(operatorEmail)).toHaveLength(1);
	});

	it('takes the level down again for a court action reported within fourteen days', async () => {
		const { levelId } = await countered();
		const token = await world.mailedToken('holder@example.org', 'claimant');
		world.setTime('2030-01-22T12:00:00Z');
		await world.takedowns.runJob();

		await world.takedowns.reportCourtAction(token, 'Filed');

		expect(await world.level(levelId)).toMatchObject({ takenDown: true });
	});

	it('does not accept a court action after the fourteenth business day', async () => {
		await countered();
		const token = await world.mailedToken('holder@example.org', 'claimant');
		world.setTime('2030-01-28T12:00:00Z');
		await world.takedowns.runJob();

		await expect(world.takedowns.reportCourtAction(token, 'Filed')).rejects.toMatchObject({
			status: 409
		});
	});

	it('is refused when it comes too late, after the files are deleted', async () => {
		const levelId = await world.publish(uploader);
		const noticeId = await world.report(levelId);
		const token = await world.mailedToken(uploader.email, 'uploader');

		world.setTime('2030-08-01T12:00:00Z');
		await world.takedowns.runJob();
		await world.takedowns.runJob();

		await expect(world.takedowns.counter(token, counterNotice)).rejects.toMatchObject({
			status: 409
		});
		expect(await world.level(levelId)).toMatchObject({ takenDown: true, filesPurged: true });
		expect(await world.notice(noticeId)).toMatchObject({ status: 'upheld' });
		const final = mailsTo(uploader.email).filter((subject) => subject.includes('final'));
		expect(final).toHaveLength(1);
	});
});

describe('several notices and accounts', () => {
	it('keeps a level down while a second notice stands', async () => {
		const levelId = await world.publish(uploader);
		await world.report(levelId);
		await world.report(levelId, claimant('other@example.org', '198.51.100.2'));

		await world.takedowns.withdraw(await world.mailedToken('holder@example.org', 'claimant'));
		expect(await world.level(levelId)).toMatchObject({ takenDown: true });

		await world.takedowns.withdraw(await world.mailedToken('other@example.org', 'claimant'));
		expect(await world.level(levelId)).toMatchObject({ takenDown: false });
	});

	it('suspends after three strikes and lifts that when one goes away', async () => {
		for (const songName of ['First', 'Second', 'Third']) {
			const levelId = await world.publish(uploader, { songName });
			await world.report(levelId, claimant(`${songName.toLowerCase()}@example.org`));
		}
		expect(await account(uploader)).toEqual({ suspended: true });

		await world.takedowns.withdraw(await world.mailedToken('third@example.org', 'claimant'));

		expect(await account(uploader)).toEqual({ suspended: false });
		expect(mailsTo(uploader.email)).toContain('Your account is suspended');
	});

	it('still works when the uploader deleted the account before confirmation', async () => {
		const levelId = await world.publish(uploader);
		const noticeId = await world.takedowns.submit({ levelId, claimant: claimant(), claim });
		const token = await world.mailedToken('holder@example.org', 'confirm');
		await world.levels.removeUserContent(uploader.id);
		await world.surreal.query(surql`DELETE ${userRecord(uploader.id)}`);

		await world.takedowns.confirm(token);
		await world.takedowns.runJob();

		expect(await world.notice(noticeId)).toMatchObject({ status: 'active' });
		expect(mailsTo(uploader.email)).toEqual([]);
		const next = await world.createUser('again');
		await expect(world.publish(next)).rejects.toMatchObject({ status: 451 });
	});

	it('refuses levels with the same recording from anyone, also as a new version', async () => {
		const levelId = await world.publish(uploader);
		const other = await world.createUser('other');
		const otherId = await world.publish(other, { songName: 'Another Song' });
		await world.report(levelId);

		await expect(world.publish(other)).rejects.toMatchObject({ status: 451 });
		const song = alteredCopy(makeSong('Fixture Song'));
		const disguised = world.publish(other, { songName: 'Another Name', song });
		await expect(disguised).rejects.toMatchObject({ status: 451 });
		await expect(world.publish(other, { songName: 'A Third Song' })).resolves.toBeTruthy();
		const change = world.levels.replace(other, otherId, details, createLevelUpload());
		await expect(change).rejects.toMatchObject({ status: 451 });
	});

	it('blocks the songs of earlier versions too, and shows the operator other levels with them', async () => {
		const levelId = await world.publish(uploader);
		const other = await world.createUser('other');
		const otherId = await world.publish(other);
		const changed = createLevelUpload({ songName: 'Another Song' });
		await world.levels.replace(uploader, levelId, details, changed);
		const noticeId = await world.report(levelId);

		await expect(world.publish(other)).rejects.toMatchObject({ status: 451 });
		const { sameSong } = await world.notice(noticeId);
		expect(sameSong.map((level) => level.id)).toEqual([otherId]);
	});
});

describe('misuse and the operator', () => {
	it('holds notices of a sender who reports many levels', async () => {
		const levelIds = [];
		for (const songName of ['One', 'Two', 'Three', 'Four', 'Five', 'Six']) {
			const owner = await world.createUser(songName);
			levelIds.push(await world.publish(owner, { songName }));
		}
		const noticeIds = [];
		for (const levelId of levelIds) {
			noticeIds.push(await world.report(levelId));
		}

		expect(await world.notice(noticeIds[4])).toMatchObject({ status: 'active' });
		expect(await world.notice(noticeIds[5])).toMatchObject({ status: 'held' });
		expect(await world.level(levelIds[5])).toMatchObject({ takenDown: false });

		await world.takedowns.operatorTakeDown(noticeIds[5], 'Admin');
		expect(await world.level(levelIds[5])).toMatchObject({ takenDown: true });
	});

	it('lets the operator reject a false notice and holds the sender’s next one', async () => {
		const levelId = await world.publish(uploader);
		const noticeId = await world.report(levelId);

		await world.takedowns.operatorReject(noticeId, 'Admin');
		expect(await world.level(levelId)).toMatchObject({ takenDown: false });

		const next = await world.report(levelId);
		expect(await world.notice(next)).toMatchObject({ status: 'held' });
		expect(await world.level(levelId)).toMatchObject({ takenDown: false });
	});

	it('mails the answer to an objection and logs every step', async () => {
		const levelId = await world.publish(uploader);
		await world.report(levelId);
		const token = await world.mailedToken(uploader.email, 'uploader');
		await world.takedowns.complain(token, 'Please check this.');
		const { complaints } = await world.takedowns.queue();

		await world.takedowns.answerComplaint(complaints[0].id, 'We checked it.', 'Admin');
		await world.takedowns.runJob();

		const answer = world.mails.findLast((mail) => mail.subject === 'Your objection was decided');
		expect(answer?.text).toContain('We checked it.');
		const { log } = await world.takedowns.queue();
		expect(log.map((line) => line.action)).toEqual(
			expect.arrayContaining(['notice received', 'confirmed', 'taken down', 'objection answered'])
		);
	});
});
