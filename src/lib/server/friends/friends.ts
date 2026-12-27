/**
 * Friend requests, friends and blocks. Who is refused or blocked is not told: their request goes on looking open
 * to them.
 */
import { surql, type RecordId, type Surreal } from 'surrealdb';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { createLock } from '#lib/server/storage/lock.ts';
import { friendLimits, type FriendLists, type Person, type Relation } from '#lib/shared/friends.ts';
import { friendRecords } from './friendRecords';

interface FriendshipRow {
	id: RecordId;
	requester: RecordId;
	addressee: RecordId;
	state: 'open' | 'friends' | 'refused' | 'withdrawn';
}

function pairOf(first: string, second: string): string {
	return [first, second].sort().join('/');
}

export class Friends {
	/** Two people may ask each other at the same moment. */
	private readonly withLock = createLock();

	constructor(private readonly surreal: Surreal) {}

	async lists(userId: string): Promise<FriendLists> {
		const user = userRecord(userId);
		const friends = await this.people(await friendRecords(this.surreal, userId));
		const received = await this.peopleOf(
			surql`SELECT VALUE requester FROM friendship WHERE addressee = ${user} AND state = 'open'`
		);
		const sent = await this.peopleOf(
			surql`SELECT VALUE addressee FROM friendship
				WHERE requester = ${user} AND state IN ['open', 'refused']`
		);
		const blocked = await this.peopleOf(
			surql`SELECT VALUE blocked FROM playerBlock WHERE blocker = ${user}`
		);
		return { friends, received, sent, blocked };
	}

	async countReceived(userId: string): Promise<number> {
		const open = await queryRows(
			this.surreal,
			surql`SELECT VALUE id FROM friendship
				WHERE addressee = ${userRecord(userId)} AND state = 'open'`
		);
		return open.length;
	}

	/** How the page of another account is shown to somebody. */
	async relation(userId: string, otherId: string): Promise<Relation> {
		if (await this.hasBlocked(userId, otherId)) return 'blocked';
		const friendship = await this.find(userId, otherId);
		if (!friendship || friendship.state === 'withdrawn') return 'none';
		if (friendship.state === 'friends') return 'friends';
		if (idOf(friendship.requester) === userId) return 'sent';
		if (friendship.state === 'open') return 'received';
		return 'none';
	}

	/** Also accepts, if the other one has asked before. */
	request(userId: string, otherId: string): Promise<void> {
		return this.withLock(async () => {
			await this.requireOther(userId, otherId);
			if (await this.hasBlocked(userId, otherId)) {
				throw new RequestError(409, 'You have blocked this player. Unblock them first.');
			}
			await this.requireRoom(userId);
			const friendship = await this.find(userId, otherId);
			if (!friendship) {
				await this.create(userId, otherId);
				return;
			}
			await this.askAgain(userId, friendship);
		});
	}

	accept(userId: string, otherId: string): Promise<void> {
		return this.withLock(async () => {
			const friendship = await this.requireReceived(userId, otherId);
			await this.requireRoom(userId);
			await this.setState(friendship, 'friends');
		});
	}

	/** The other one is not told. */
	refuse(userId: string, otherId: string): Promise<void> {
		return this.withLock(async () => {
			await this.setState(await this.requireReceived(userId, otherId), 'refused');
		});
	}

	/** Takes a request back. A refused one stays known, or asking again and again would work. */
	cancel(userId: string, otherId: string): Promise<void> {
		return this.withLock(async () => {
			const friendship = await this.find(userId, otherId);
			const isOwn = friendship && idOf(friendship.requester) === userId;
			if (!isOwn || !['open', 'refused'].includes(friendship.state)) {
				throw new RequestError(404, 'There is no such request.');
			}
			if (friendship.state === 'refused') {
				await this.setState(friendship, 'withdrawn');
				return;
			}
			await this.surreal.query(surql`DELETE ${friendship.id}`);
		});
	}

	remove(userId: string, otherId: string): Promise<void> {
		return this.withLock(async () => {
			const friendship = await this.find(userId, otherId);
			if (friendship?.state !== 'friends') {
				throw new RequestError(404, 'You are not friends.');
			}
			await this.surreal.query(surql`DELETE ${friendship.id}`);
		});
	}

	block(userId: string, otherId: string): Promise<void> {
		return this.withLock(async () => {
			await this.requireOther(userId, otherId);
			if (await this.hasBlocked(userId, otherId)) return;
			const block = { blocker: userRecord(userId), blocked: userRecord(otherId) };
			await this.surreal.query(surql`CREATE playerBlock CONTENT ${block}`);
			const friendship = await this.find(userId, otherId);
			if (!friendship) return;
			const isOpenFromOther = friendship.state === 'open' && idOf(friendship.requester) === otherId;
			if (isOpenFromOther) {
				await this.setState(friendship, 'refused');
				return;
			}
			if (friendship.state !== 'friends' && friendship.state !== 'open') return;
			await this.surreal.query(surql`DELETE ${friendship.id}`);
		});
	}

	unblock(userId: string, otherId: string): Promise<void> {
		return this.withLock(async () => {
			await this.surreal.query(
				surql`DELETE playerBlock WHERE blocker = ${userRecord(userId)}
					AND blocked = ${userRecord(otherId)}`
			);
		});
	}

	async removeAllOf(userId: string): Promise<void> {
		const user = userRecord(userId);
		await this.surreal.query(
			surql`DELETE friendship WHERE requester = ${user} OR addressee = ${user}`
		);
		await this.surreal.query(
			surql`DELETE playerBlock WHERE blocker = ${user} OR blocked = ${user}`
		);
		await this.surreal.query(surql`DELETE suggestionOptOut WHERE user = ${user}`);
	}

	private async create(userId: string, otherId: string): Promise<void> {
		// Looks sent to who is blocked, and is never shown to who has blocked them
		let state = 'open';
		if (await this.hasBlocked(otherId, userId)) state = 'refused';
		const friendship = {
			pair: pairOf(userId, otherId),
			requester: userRecord(userId),
			addressee: userRecord(otherId),
			state
		};
		await this.surreal.query(surql`CREATE friendship CONTENT ${friendship}`);
	}

	private async askAgain(userId: string, friendship: FriendshipRow): Promise<void> {
		const isOwn = idOf(friendship.requester) === userId;
		if (friendship.state === 'friends') throw new RequestError(409, 'You are friends already.');
		if (isOwn) {
			if (friendship.state === 'withdrawn') await this.setState(friendship, 'refused');
			return;
		}
		if (friendship.state === 'withdrawn') {
			await this.surreal.query(surql`DELETE ${friendship.id}`);
			await this.create(userId, idOf(friendship.requester));
			return;
		}
		if (await this.hasBlocked(idOf(friendship.requester), userId)) return;
		await this.setState(friendship, 'friends');
	}

	private async find(first: string, second: string): Promise<FriendshipRow | undefined> {
		return queryFirst<FriendshipRow>(
			this.surreal,
			surql`SELECT * FROM friendship WHERE pair = ${pairOf(first, second)}`
		);
	}

	private async setState({ id }: FriendshipRow, state: FriendshipRow['state']): Promise<void> {
		await this.surreal.query(surql`UPDATE ${id} SET state = ${state}`);
	}

	private async hasBlocked(userId: string, otherId: string): Promise<boolean> {
		const block = await queryFirst(
			this.surreal,
			surql`SELECT id FROM playerBlock WHERE blocker = ${userRecord(userId)}
				AND blocked = ${userRecord(otherId)}`
		);
		return block !== undefined;
	}

	private async requireReceived(userId: string, otherId: string): Promise<FriendshipRow> {
		const friendship = await this.find(userId, otherId);
		const isReceived = friendship && idOf(friendship.addressee) === userId;
		if (!isReceived || friendship.state !== 'open') {
			throw new RequestError(404, 'There is no such request any more.');
		}
		return friendship;
	}

	private async requireOther(userId: string, otherId: string): Promise<void> {
		if (userId === otherId) throw new RequestError(400, 'That is you.');
		const other = await queryFirst(
			this.surreal,
			surql`SELECT id FROM ${userRecord(otherId)} WHERE suspended != true`
		);
		if (!other) throw new RequestError(404, 'There is no such player.');
	}

	private async requireRoom(userId: string): Promise<void> {
		const user = userRecord(userId);
		const sent = await queryRows(
			this.surreal,
			surql`SELECT VALUE id FROM friendship
				WHERE requester = ${user} AND state IN ['open', 'refused']`
		);
		const friends = await friendRecords(this.surreal, userId);
		if (sent.length >= friendLimits.openRequests) {
			throw new RequestError(409, 'You have many open requests. Wait for answers first.');
		}
		if (friends.length >= friendLimits.friends) {
			throw new RequestError(409, `You can have up to ${friendLimits.friends} friends.`);
		}
	}

	private async peopleOf(query: Parameters<typeof queryRows>[1]): Promise<Person[]> {
		return this.people(await queryRows<RecordId>(this.surreal, query));
	}

	private async people(records: RecordId[]): Promise<Person[]> {
		if (records.length === 0) return [];
		return queryRows<Person>(
			this.surreal,
			surql`SELECT record::id(id) AS id, name FROM ${records}
				WHERE suspended != true ORDER BY name`
		);
	}
}
