/**
 * Notifications on the site. A level is checked every time they are read, so that one which is not public
 * any more never shows.
 */
import { BoundQuery, RecordId, surql, type Surreal } from 'surrealdb';
import { queryRows } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import { blockedRecords } from '#lib/server/friends/friendRecords.ts';
import { findLevel, levelRecord, userRecord } from '#lib/server/levels/levelRecords.ts';
import { listable } from '#lib/server/levels/search.ts';
import { readBadges } from '#lib/server/profiles/profileRecords.ts';
import { createLock } from '#lib/server/storage/lock.ts';
import type { Clock } from '#lib/server/takedowns/time.ts';
import {
	notificationCovers,
	type MessageNotification,
	type NotificationEntry
} from '#lib/shared/following.ts';
import { emptyBadge, type ProfileBadge } from '#lib/shared/profiles.ts';
import { coverLevelOf, type CoverRow } from './coverLevels';
import { messageStatement, type PlayerMessage } from './playerMessage';

/** Levels that a mapper publishes within this time join one unread notification. */
const groupMilliseconds = 24 * 3_600_000;
const entriesShown = 50;

/** What may be shown of each kind; a further kind adds its condition here. */
const shown = `(kind = 'message'
	OR (kind = 'newLevel' AND count(levels[WHERE ${listable}]) > 0))`;

interface NotificationRow {
	id: string;
	kind: NotificationEntry['kind'];
	/** Missing for messages. */
	actor?: RecordId;
	actorName?: string;
	title?: string;
	text?: string;
	link?: MessageNotification['link'];
	levelIds: RecordId[];
	readAt?: unknown;
	updatedAt: unknown;
}

function actorIds(actor: RecordId | undefined): string[] {
	if (actor === undefined) return [];
	return [idOf(actor)];
}

export class Notifications {
	/** Two levels published at the same moment join the same notification. */
	private readonly withLock = createLock();

	constructor(
		private readonly surreal: Surreal,
		private readonly clock: Clock
	) {}

	/** To be called once, when a level becomes public for the first time. */
	announceLevel(levelId: string): Promise<void> {
		return this.withLock(async () => {
			const level = await findLevel(this.surreal, levelId);
			if (level?.visibility !== 'public') return;
			const followers = await this.followersToTell(level.ownerId);
			if (followers.length === 0) return;
			const actor = userRecord(level.ownerId);
			const grouped = await this.joinUnread(actor, followers, levelRecord(levelId));
			const known = new Set(grouped.map(idOf));
			const others = followers.filter((follower) => !known.has(idOf(follower)));
			await this.create(actor, others, levelRecord(levelId));
		});
	}

	/** Writes to one player in the name of the site. */
	async sendMessage(userId: string, message: PlayerMessage): Promise<void> {
		await this.surreal.query(messageStatement(userId, message, this.clock()));
	}

	async unreadCount(userId: string): Promise<number> {
		const query = await this.visibleTo(userId, 'SELECT VALUE id');
		const unread = await queryRows(this.surreal, query.append(surql` AND readAt = NONE`));
		return unread.length;
	}

	/** The newest first. */
	async list(userId: string): Promise<NotificationEntry[]> {
		const query = await this.visibleTo(
			userId,
			`SELECT record::id(id) AS id, kind, actor, actor.name AS actorName,
				title, text, link, levels[WHERE ${listable}].id AS levelIds, readAt, updatedAt`
		);
		query.append(surql` ORDER BY updatedAt DESC LIMIT ${entriesShown}`);
		const rows = await queryRows<NotificationRow>(this.surreal, query);
		const badges = await readBadges(
			this.surreal,
			rows.flatMap(({ actor }) => actorIds(actor))
		);
		return Promise.all(rows.map((row) => this.entryOf(row, badges)));
	}

	/** One of somebody's notifications, or all of them without `notificationId`. */
	async markRead(userId: string, notificationId?: string): Promise<void> {
		const query = surql`UPDATE notification SET readAt = ${this.clock()}
			WHERE user = ${userRecord(userId)} AND readAt = NONE`;
		if (notificationId !== undefined) {
			query.append(surql` AND id = ${new RecordId('notification', notificationId)}`);
		}
		await this.surreal.query(query);
	}

	/** For the deletion of a level. */
	async removeLevel(levelId: string): Promise<void> {
		const level = levelRecord(levelId);
		await this.surreal.query(
			surql`UPDATE notification SET levels -= ${level} WHERE levels CONTAINS ${level}`
		);
		await this.surreal.query(
			surql`DELETE notification WHERE kind = 'newLevel' AND array::len(levels) = 0`
		);
	}

	async removeAllOf(userId: string): Promise<void> {
		const user = userRecord(userId);
		await this.surreal.query(surql`DELETE notification WHERE user = ${user} OR actor = ${user}`);
	}

	/** `selection` is SurrealQL and never comes from visitors. Nothing of blocked players is shown. */
	private async visibleTo(userId: string, selection: string): Promise<BoundQuery> {
		const blocked = await blockedRecords(this.surreal, userId);
		return new BoundQuery(`${selection} FROM notification WHERE ${shown}`).append(
			surql` AND user = ${userRecord(userId)} AND actor NOT IN ${blocked}`
		);
	}

	private async entryOf(
		row: NotificationRow,
		badges: Map<string, ProfileBadge>
	): Promise<NotificationEntry> {
		const entry = {
			id: row.id,
			levels: await this.newestCovers(row.levelIds),
			levelCount: row.levelIds.length,
			isRead: row.readAt !== undefined,
			date: String(row.updatedAt)
		};
		if (row.kind === 'message') {
			const { kind, title, text = '', link } = row;
			return { ...entry, kind, title, text, link };
		}
		const [id = ''] = actorIds(row.actor);
		const actor = { id, name: row.actorName || '', badge: badges.get(id) || emptyBadge };
		return { ...entry, kind: row.kind, actor };
	}

	private async newestCovers(levelIds: RecordId[]) {
		const newest = levelIds.slice(-notificationCovers).reverse();
		const rows = await queryRows<CoverRow>(
			this.surreal,
			surql`SELECT record::id(id) AS id, title, coverHash, createdAt FROM ${newest}
				ORDER BY createdAt DESC`
		);
		return rows.map(coverLevelOf);
	}

	private async followersToTell(mapperId: string): Promise<RecordId[]> {
		const blocked = await blockedRecords(this.surreal, mapperId);
		return queryRows<RecordId>(
			this.surreal,
			surql`SELECT VALUE follower FROM follow
				WHERE followed = ${userRecord(mapperId)} AND follower NOT IN ${blocked}`
		);
	}

	/** Returns who had a notification for it to join. */
	private async joinUnread(
		actor: RecordId,
		followers: RecordId[],
		level: RecordId
	): Promise<RecordId[]> {
		const now = this.clock();
		const since = new Date(now.getTime() - groupMilliseconds);
		return queryRows<RecordId>(
			this.surreal,
			surql`UPDATE notification SET levels += ${level}, updatedAt = ${now}
				WHERE actor = ${actor} AND kind = 'newLevel' AND readAt = NONE AND createdAt > ${since}
				AND user IN ${followers} RETURN VALUE user`
		);
	}

	private async create(actor: RecordId, followers: RecordId[], level: RecordId): Promise<void> {
		if (followers.length === 0) return;
		const now = this.clock();
		const notifications = followers.map((user) => ({
			user,
			actor,
			kind: 'newLevel',
			levels: [level],
			createdAt: now,
			updatedAt: now
		}));
		await this.surreal.query(surql`INSERT INTO notification ${notifications}`);
	}
}
