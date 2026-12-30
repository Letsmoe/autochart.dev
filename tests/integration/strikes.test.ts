import { surql } from 'surrealdb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findAccounts, findAdminAccount } from '#lib/server/admin/accounts.ts';
import { readActivity } from '#lib/server/admin/activity.ts';
import { findAnyLevels } from '#lib/server/admin/levels.ts';
import { countOpenWork, readOverview } from '#lib/server/admin/overview.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryRows } from '#lib/server/db/client.ts';
import { Notifications } from '#lib/server/following/notifications.ts';
import { parseSearchFilters, searchLevels } from '#lib/server/levels/search.ts';
import { claimant, createTakedownWorld, type TakedownWorld } from '../support/takedownWorld';

let world: TakedownWorld;
let admin: SessionUser;
let player: SessionUser;

beforeEach(async () => {
	world = await createTakedownWorld();
	admin = await world.createUser('admin', 'admin');
	player = await world.createUser('player');
});

afterEach(async () => {
	await world.close();
});

function decision(note: string, targetId = player.id) {
	return { admin, targetId, note };
}

async function strikeTimes(count: number) {
	for (let number = 1; number <= count; number += 1) {
		await world.takedowns.giveStrike(decision(`Reason ${number}`));
	}
}

async function account(user = player) {
	const found = await findAdminAccount(world.surreal, user.id);
	if (!found) throw new Error('The account is gone');
	return found;
}

async function mailsToPlayer() {
	await world.takedowns.runJob();
	return world.mails.filter((mail) => mail.recipient === player.email);
}

async function publicTitles(): Promise<string[]> {
	const filters = parseSearchFilters(new URLSearchParams());
	return (await searchLevels(world.surreal, filters)).levels.map((level) => level.title);
}

describe("a moderator's strike", () => {
	it('needs a reason, which the account holder is told', async () => {
		await expect(world.takedowns.giveStrike(decision(' '))).rejects.toMatchObject({ status: 400 });
		await strikeTimes(1);

		const [mail] = await mailsToPlayer();
		expect(mail.text).toContain('Reason 1');
		const notifications = new Notifications(world.surreal, () => new Date());
		const [message] = await notifications.list(player.id);
		expect(message).toMatchObject({ kind: 'message', title: 'Your account received a strike' });
		expect(message).toHaveProperty('text', expect.stringContaining('Reason 1'));
		expect(await world.takedowns.strikesOf(player.id)).toMatchObject([
			{ source: 'moderator', reason: 'Reason 1', counts: true }
		]);
	});

	it('suspends at the third one, and not any more once one is taken back', async () => {
		await strikeTimes(2);
		expect(await account()).toMatchObject({ suspended: false });
		await strikeTimes(1);
		expect(await account()).toMatchObject({ suspended: true, suspendedBy: 'strikes' });

		const [newest] = await world.takedowns.strikesOf(player.id);
		await world.takedowns.revokeStrike(decision('', newest.id));

		expect(await account()).toMatchObject({ suspended: false });
		const again = world.takedowns.revokeStrike(decision('', newest.id));
		await expect(again).rejects.toMatchObject({ status: 409 });
	});

	it('counts together with copyright notices', async () => {
		await strikeTimes(2);
		await world.report(await world.publish(player), claimant());

		expect(await account()).toMatchObject({ suspended: true });
	});

	it('stops counting after a year', async () => {
		await strikeTimes(3);
		world.setTime('2031-01-08T12:00:00Z');
		await world.takedowns.runJob();

		expect(await account()).toMatchObject({ suspended: false });
		const strikes = await world.takedowns.strikesOf(player.id);
		expect(strikes.map((strike) => strike.counts)).toEqual([false, false, false]);
	});

	it('is forgiven when a moderator lifts the suspension it led to', async () => {
		await strikeTimes(3);
		await world.takedowns.liftSuspension(decision('Talked to them'));
		world.setTime('2030-01-08T12:00:00Z');
		await world.takedowns.runJob();
		expect(await account()).toMatchObject({ suspended: false });

		await strikeTimes(1);
		expect(await account()).toMatchObject({ suspended: false });
	});
});

describe('a ban', () => {
	it('takes the levels offline, ends the sessions and tells why', async () => {
		await world.publish(player);
		await world.surreal.query(surql`CREATE session SET userId = ${player.id}, token = 'token',
			expiresAt = time::now() + 1d, createdAt = time::now(), updatedAt = time::now()`);

		await expect(world.takedowns.suspend(decision(''))).rejects.toMatchObject({ status: 400 });
		await world.takedowns.suspend(decision('Spam'));

		expect(await publicTitles()).toEqual([]);
		expect(await queryRows(world.surreal, surql`SELECT * FROM session`)).toEqual([]);
		expect(await account()).toMatchObject({ suspendedBy: 'moderator', suspensionReason: 'Spam' });
		const [mail] = await mailsToPlayer();
		expect(mail.text).toContain('for good');
		expect(mail.text).toContain('Spam');

		await world.takedowns.liftSuspension(decision(''));
		expect(await publicTitles()).toEqual(['Fixture Song']);
	});

	it('ends by itself on its day, and only then', async () => {
		await world.takedowns.suspend(decision('Spam'), new Date('2030-01-14T12:00:00Z'));
		const forGood = await world.createUser('other');
		await world.takedowns.suspend(decision('Worse', forGood.id));

		world.setTime('2030-01-14T11:59:00Z');
		await world.takedowns.runJob();
		expect(await account()).toMatchObject({ suspended: true });

		world.setTime('2030-01-14T12:00:00Z');
		await world.takedowns.runJob();
		expect(await account()).toMatchObject({ suspended: false });
		expect(await account(forGood)).toMatchObject({ suspended: true });
	});

	it('never hits admins, not even through notices', async () => {
		const toAdmin = decision('Reason', admin.id);
		await expect(world.takedowns.suspend(toAdmin)).rejects.toMatchObject({ status: 403 });
		await expect(world.takedowns.giveStrike(toAdmin)).rejects.toMatchObject({ status: 403 });

		for (const songName of ['First', 'Second', 'Third']) {
			const levelId = await world.publish(admin, { songName });
			await world.report(levelId, claimant(`${songName.toLowerCase()}@example.org`));
		}
		expect(await account(admin)).toMatchObject({ suspended: false });
	});
});

describe("the admins' pages", () => {
	it('show what waits and how the site is doing', async () => {
		await world.publish(player);
		await world.takedowns.suspend(decision('Spam'));

		expect(await countOpenWork(world.surreal)).toEqual({
			reports: 0,
			takedowns: 0,
			verification: 0
		});
		const overview = await readOverview(world.surreal, new Date());
		expect(overview.totals).toEqual({
			publicLevels: 0,
			accounts: 2,
			suspendedAccounts: 1,
			blockedSongs: 0,
			downloads: 0
		});
		expect(overview.uploads.at(-1)?.count).toBe(1);
		expect(overview.signUps.at(-1)?.count).toBe(2);
	});

	it('find accounts by name or mail address, and levels in any state', async () => {
		const levelId = await world.publish(player);
		await world.takedowns.suspend(decision('Spam'));
		const names = async (search: string, onlySuspended: boolean) => {
			const found = await findAccounts(world.surreal, search, onlySuspended);
			return found.map((found) => found.name).sort();
		};

		expect(await names('', false)).toEqual(['admin', 'player']);
		expect(await names('', true)).toEqual(['player']);
		expect(await names(player.email.toUpperCase(), false)).toEqual(['player']);
		expect(await names('nobody', false)).toEqual([]);
		const levels = await findAnyLevels(world.surreal, 'fixture');
		expect(levels.map((level) => level.id)).toEqual([levelId]);
	});

	it('log decisions with names instead of ids', async () => {
		await strikeTimes(3);
		const levelId = await world.publish(admin);
		await world.report(levelId);

		const activities = await readActivity(world.surreal, 20);
		expect(activities).toContainEqual(
			expect.objectContaining({ actor: 'admin', action: 'give strike', target: 'player' })
		);
		expect(activities).toContainEqual(
			expect.objectContaining({
				actor: 'system',
				action: 'suspend account',
				note: 'player, 3 strikes within 365 days'
			})
		);
		expect(activities).toContainEqual(
			expect.objectContaining({ action: 'taken down', target: 'Fixture Song' })
		);
	});
});
