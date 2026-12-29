/**
 * The badges accounts hold. A job compares them with what the rules say, so that no request waits for it and
 * accounts from before get theirs as well. A badge whose reason is gone is not shown any more.
 */
import { RecordId, surql, type Surreal } from 'surrealdb';
import { queryFirst, queryRows, retryOnConflict, type Queryable } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { badgeIds, badges, type BadgeId } from '#lib/shared/badges.ts';
import { findHolders, type Holders } from './badgeRules';

interface StoredBadge {
	userId: string;
	badge: BadgeId;
	isLost: boolean;
}

export interface BadgeShelf {
	/** In the order of `badges`. */
	earned: BadgeId[];
	isHidden: boolean;
}

function badgeRecord(userId: string, badge: BadgeId): RecordId {
	return new RecordId('badge', `${userId}_${badge}`);
}

function settingRecord(userId: string): RecordId {
	return new RecordId('badgeSetting', userId);
}

function inOrder(held: BadgeId[]): BadgeId[] {
	return badgeIds.filter((badge) => held.includes(badge));
}

/** For a player who withdraws from the leaderboards: nothing that came from plays stays. */
export async function removePlayBadges(database: Queryable, userId: string): Promise<void> {
	const fromPlays = badgeIds.filter((badge) => badges[badge].isFromPlays);
	await database.query(
		surql`DELETE badge WHERE user = ${userRecord(userId)} AND badge IN ${fromPlays}`
	);
}

export class BadgeService {
	constructor(private readonly surreal: Surreal) {}

	/** Gives what has been earned and takes what has lost its reason. */
	async runJob(): Promise<void> {
		const holders = await findHolders(this.surreal);
		const stored = await queryRows<StoredBadge>(
			this.surreal,
			surql`SELECT record::id(user) AS userId, badge, lostAt != NONE AS isLost FROM badge`
		);
		await this.giveEarned(holders, stored);
		for (const entry of stored) {
			if (!holders[entry.badge]?.has(entry.userId)) await this.take(entry);
		}
	}

	/** What `viewerId` sees of an account's badges. */
	async shelfOf(userId: string, viewerId: string | undefined): Promise<BadgeShelf> {
		const setting = await queryFirst<{ isHidden: boolean }>(
			this.surreal,
			surql`SELECT isHidden FROM ${settingRecord(userId)}`
		);
		const isHidden = setting?.isHidden === true;
		if (isHidden && viewerId !== userId) return { earned: [], isHidden };
		const held = await queryRows<BadgeId>(
			this.surreal,
			surql`SELECT VALUE badge FROM badge WHERE user = ${userRecord(userId)} AND lostAt = NONE`
		);
		return { earned: inOrder(held), isHidden };
	}

	/** Those the account has not been told about yet. */
	async newsOf(userId: string): Promise<BadgeId[]> {
		const held = await queryRows<BadgeId>(
			this.surreal,
			surql`SELECT VALUE badge FROM badge
				WHERE user = ${userRecord(userId)} AND lostAt = NONE AND isSeen = false`
		);
		return inOrder(held);
	}

	async markSeen(userId: string): Promise<void> {
		await this.surreal.query(
			surql`UPDATE badge SET isSeen = true WHERE user = ${userRecord(userId)}`
		);
	}

	async setHidden(userId: string, isHidden: boolean): Promise<void> {
		await this.surreal.query(
			surql`UPSERT ${settingRecord(userId)} CONTENT ${{ user: userRecord(userId), isHidden }}`
		);
	}

	/** For the deletion of an account. */
	async removeAllOf(userId: string): Promise<void> {
		await this.surreal.query(surql`DELETE badge WHERE user = ${userRecord(userId)}`);
		await this.surreal.query(surql`DELETE ${settingRecord(userId)}`);
	}

	private async giveEarned(holders: Holders, stored: StoredBadge[]): Promise<void> {
		const known = new Map(stored.map((entry) => [`${entry.userId}_${entry.badge}`, entry]));
		for (const badge of badgeIds) {
			for (const userId of holders[badge]) {
				const entry = known.get(`${userId}_${badge}`);
				if (entry === undefined) await this.give(userId, badge);
				if (entry?.isLost) await this.giveBack(userId, badge);
			}
		}
	}

	private async give(userId: string, badge: BadgeId): Promise<void> {
		const record = badgeRecord(userId, badge);
		const content = { user: userRecord(userId), badge, isSeen: false };
		await retryOnConflict(async () => {
			await this.surreal.query(surql`UPSERT ${record} MERGE ${content}`);
		});
	}

	/** One that was had before is not news again. */
	private async giveBack(userId: string, badge: BadgeId): Promise<void> {
		await this.surreal.query(surql`UPDATE ${badgeRecord(userId, badge)} SET lostAt = NONE`);
	}

	/** Nothing about plays is kept once it does not hold; of the others, that they were announced. */
	private async take({ userId, badge, isLost }: StoredBadge): Promise<void> {
		const record = badgeRecord(userId, badge);
		if (badges[badge]?.isFromPlays) {
			await this.surreal.query(surql`DELETE ${record}`);
			return;
		}
		if (!isLost) await this.surreal.query(surql`UPDATE ${record} SET lostAt = time::now()`);
	}
}
