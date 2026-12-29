/** Who follows which mapper. Only the number of followers is told to others. */
import { BoundQuery, surql, type RecordId, type Surreal } from 'surrealdb';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { listable } from '#lib/server/levels/search.ts';
import { readBadges } from '#lib/server/profiles/profileRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { createLock } from '#lib/server/storage/lock.ts';
import { followLimit, type FollowedMapper, type FollowState } from '#lib/shared/following.ts';
import { emptyBadge } from '#lib/shared/profiles.ts';
import { coverLevelOf, type CoverRow } from './coverLevels';

const coversShown = 4;

interface MapperRow {
	id: string;
	name: string;
	levelCount: number;
	newestLevels: CoverRow[];
}

const mapperFields = `SELECT record::id(id) AS id, name,
	count((SELECT VALUE id FROM level WHERE owner = $parent.id AND ${listable})) AS levelCount,
	(SELECT record::id(id) AS id, title, coverHash, createdAt FROM level
		WHERE owner = $parent.id AND ${listable}
		ORDER BY createdAt DESC LIMIT ${coversShown}) AS newestLevels
	FROM `;

export class Follows {
	/** Two clicks at once must not pass the limit or create the same follow twice. */
	private readonly withLock = createLock();

	constructor(private readonly surreal: Surreal) {}

	follow(userId: string, mapperId: string): Promise<void> {
		return this.withLock(async () => {
			await this.requireFollowable(userId, mapperId);
			if (await this.isFollowing(userId, mapperId)) return;
			await this.requireRoom(userId);
			const follow = { follower: userRecord(userId), followed: userRecord(mapperId) };
			await this.surreal.query(surql`CREATE follow CONTENT ${follow}`);
		});
	}

	unfollow(userId: string, mapperId: string): Promise<void> {
		return this.withLock(async () => {
			await this.surreal.query(
				surql`DELETE follow WHERE follower = ${userRecord(userId)}
					AND followed = ${userRecord(mapperId)}`
			);
		});
	}

	async state(mapperId: string, viewerId: string | undefined): Promise<FollowState> {
		const followers = await queryRows(
			this.surreal,
			surql`SELECT VALUE id FROM follow
				WHERE followed = ${userRecord(mapperId)} AND follower.suspended != true`
		);
		let isFollowed = false;
		if (viewerId !== undefined) isFollowed = await this.isFollowing(viewerId, mapperId);
		return { isFollowed, followerCount: followers.length };
	}

	/** The mappers somebody follows, the latest first. Suspended ones are left out. */
	async list(userId: string): Promise<FollowedMapper[]> {
		const follows = await queryRows<{ followed: RecordId }>(
			this.surreal,
			surql`SELECT followed, createdAt FROM follow WHERE follower = ${userRecord(userId)}
				AND followed.suspended != true ORDER BY createdAt DESC`
		);
		if (follows.length === 0) return [];
		const records = follows.map(({ followed }) => followed);
		const query = new BoundQuery(mapperFields).append(surql`${records}`);
		const rows = await queryRows<MapperRow>(this.surreal, query);
		return this.inOrder(records.map(idOf), rows);
	}

	async removeAllOf(userId: string): Promise<void> {
		const user = userRecord(userId);
		await this.surreal.query(surql`DELETE follow WHERE follower = ${user} OR followed = ${user}`);
	}

	private async inOrder(ids: string[], rows: MapperRow[]): Promise<FollowedMapper[]> {
		const badges = await readBadges(this.surreal, ids);
		const mappers = new Map(rows.map((row) => [row.id, row]));
		return ids.flatMap((id) => {
			const row = mappers.get(id);
			if (!row) return [];
			const newestLevels = row.newestLevels.map(coverLevelOf);
			return [{ ...row, newestLevels, badge: badges.get(id) || emptyBadge }];
		});
	}

	private async isFollowing(userId: string, mapperId: string): Promise<boolean> {
		const follow = await queryFirst(
			this.surreal,
			surql`SELECT id FROM follow WHERE follower = ${userRecord(userId)}
				AND followed = ${userRecord(mapperId)}`
		);
		return follow !== undefined;
	}

	/** Who is blocked by the mapper is not told; they get no notifications. */
	private async requireFollowable(userId: string, mapperId: string): Promise<void> {
		if (userId === mapperId) throw new RequestError(400, 'That is you.');
		const mapper = await queryFirst(
			this.surreal,
			surql`SELECT id FROM ${userRecord(mapperId)} WHERE suspended != true`
		);
		if (!mapper) throw new RequestError(404, 'There is no such player.');
		const hasBlocked = await queryFirst(
			this.surreal,
			surql`SELECT id FROM playerBlock WHERE blocker = ${userRecord(userId)}
				AND blocked = ${userRecord(mapperId)}`
		);
		if (hasBlocked) {
			throw new RequestError(409, 'You have blocked this player. Unblock them first.');
		}
	}

	private async requireRoom(userId: string): Promise<void> {
		const follows = await queryRows(
			this.surreal,
			surql`SELECT VALUE id FROM follow WHERE follower = ${userRecord(userId)}`
		);
		if (follows.length >= followLimit) {
			throw new RequestError(409, `You can follow up to ${followLimit} mappers.`);
		}
	}
}
