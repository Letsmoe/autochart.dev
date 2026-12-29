/** Who may edit a level in progress together with its owner. */
import { randomBytes } from 'node:crypto';
import { surql, type RecordId, type Surreal } from 'surrealdb';
import { readLevel, recordIfGenerated } from '#lib/level/index.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import { blockedRecords, friendRecords } from '#lib/server/friends/friendRecords.ts';
import { levelRecord, userRecord } from '#lib/server/levels/levelRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { createLock } from '#lib/server/storage/lock.ts';
import {
	liveLimits,
	type Invitation,
	type Role,
	type SharedPerson,
	type SharingDetails
} from '#lib/shared/liveEditing.ts';
import { isProgressId } from '#lib/shared/levelsInProgress.ts';
import { shareLevel } from '#lib/sharing/sharedLevel.ts';
import type { Rooms } from './rooms';
import { isShared, packedContent, progressRecordOf, sharedRecord } from './sharedRecords';

type Person = Pick<SessionUser, 'id'>;

const inviteToken = /^[a-f0-9]{32}$/;
const missing = 'There is no such level.';

export interface Access {
	role: Role;
	ownerId: string;
}

export class SharedLevels {
	/** So that two people cannot take the last place, or share a level twice. */
	private readonly withLock = createLock();

	constructor(
		private readonly surreal: Surreal,
		readonly rooms: Rooms
	) {}

	/** Refuses with 404 whoever may not open the level. */
	async access({ id: userId }: Person, id: string): Promise<Access> {
		const ownerId = await this.ownerOf(id);
		if (ownerId === userId) return { role: 'owner', ownerId };
		const membership = await queryFirst(
			this.surreal,
			surql`SELECT id FROM sharedLevelMember WHERE level = ${progressRecordOf(id)}
				AND user = ${userRecord(userId)} AND level.owner.suspended != true`
		);
		if (!membership) throw new RequestError(404, missing);
		return { role: 'mapper', ownerId };
	}

	private async ownerOf(id: string): Promise<string> {
		const level = await queryFirst<{ owner: RecordId }>(
			this.surreal,
			surql`SELECT owner FROM ${progressRecordOf(id)}`
		);
		if (!level) throw new RequestError(404, missing);
		return idOf(level.owner);
	}

	async requireOwner(user: Person, id: string): Promise<void> {
		const { role } = await this.access(user, id);
		if (role !== 'owner') throw new RequestError(403, 'Only the owner of the level can do that.');
	}

	async details(user: Person, id: string): Promise<SharingDetails> {
		const { role, ownerId } = await this.access(user, id);
		const shared = await queryFirst<{ inviteToken?: string }>(
			this.surreal,
			surql`SELECT inviteToken FROM ${sharedRecord(id)}`
		);
		const level = await queryFirst<{ publishedId?: string }>(
			this.surreal,
			surql`SELECT publishedId FROM ${progressRecordOf(id)}`
		);
		const people = [await this.owner(ownerId), ...(await this.members(id))];
		const details: SharingDetails = {
			role,
			people,
			isShared: shared !== undefined,
			publishedId: level?.publishedId || '',
			inviteToken: '',
			friends: []
		};
		if (role !== 'owner') return details;
		const friends = await this.friendsBeside(ownerId, people);
		return { ...details, inviteToken: shared?.inviteToken || '', friends };
	}

	private async friendsBeside(ownerId: string, people: SharedPerson[]) {
		const records = await friendRecords(this.surreal, ownerId);
		const friends = await queryRows<{ id: string; name: string }>(
			this.surreal,
			surql`SELECT record::id(id) AS id, name FROM ${records} ORDER BY name`
		);
		return friends.filter(({ id }) => !people.some((person) => person.id === id));
	}

	/** What an invite link leads to. Undefined if it is not valid. */
	async invitation(token: string): Promise<Invitation | undefined> {
		if (!inviteToken.test(token)) return undefined;
		const shared = await queryFirst<{ id: RecordId }>(
			this.surreal,
			surql`SELECT id FROM sharedLevel WHERE inviteToken = ${token}`
		);
		if (!shared) return undefined;
		return queryFirst<Invitation>(
			this.surreal,
			surql`SELECT owner.name AS ownerName, songName
				FROM ${progressRecordOf(idOf(shared.id))} WHERE owner.suspended != true`
		);
	}

	private async owner(ownerId: string): Promise<SharedPerson> {
		const found = await queryFirst<{ name: string }>(
			this.surreal,
			surql`SELECT name FROM ${userRecord(ownerId)}`
		);
		return { id: ownerId, name: String(found?.name), role: 'owner', isCredited: true };
	}

	private async members(id: string): Promise<SharedPerson[]> {
		const rows = await queryRows<Omit<SharedPerson, 'role'>>(
			this.surreal,
			surql`SELECT record::id(user) AS id, user.name AS name, isCredited, joinedAt
				FROM sharedLevelMember WHERE level = ${progressRecordOf(id)} ORDER BY joinedAt`
		);
		return rows.map(({ id: userId, name, isCredited }) => ({
			id: userId,
			name,
			role: 'mapper',
			isCredited
		}));
	}

	/** The levels of others that somebody works on. */
	async listOf(userId: string): Promise<{ id: string; ownerId: string; ownerName: string }[]> {
		return queryRows(
			this.surreal,
			surql`SELECT record::id(level) AS id, record::id(level.owner) AS ownerId,
				level.owner.name AS ownerName FROM sharedLevelMember
				WHERE user = ${userRecord(userId)} AND level.owner.suspended != true`
		);
	}

	/** So that lists show the levels of somebody as they are, also those that are being edited. */
	async saveOpen(userId: string): Promise<void> {
		const open = this.rooms.openIds.map(progressRecordOf);
		if (open.length === 0) return;
		const user = userRecord(userId);
		const ids = await queryRows<string>(
			this.surreal,
			surql`SELECT VALUE record::id(id) FROM ${open} WHERE owner = ${user}
				OR id IN (SELECT VALUE level FROM sharedLevelMember WHERE user = ${user})`
		);
		await Promise.all(ids.map((id) => this.rooms.save(id)));
	}

	addFriend(owner: Person, id: string, friendId: string): Promise<void> {
		return this.withLock(async () => {
			await this.requireOwner(owner, id);
			const friends = await friendRecords(this.surreal, owner.id);
			if (!friends.some((friend) => idOf(friend) === friendId)) {
				throw new RequestError(403, 'You can only add friends. Send others the link.');
			}
			await this.share(id);
			await this.addMember(id, friendId);
		});
	}

	/** A new link; the one before no longer works. */
	renewLink(owner: Person, id: string): Promise<string> {
		return this.withLock(async () => {
			await this.requireOwner(owner, id);
			await this.share(id);
			const token = randomBytes(16).toString('hex');
			await this.surreal.query(surql`UPDATE ${sharedRecord(id)} SET inviteToken = ${token}`);
			return token;
		});
	}

	async revokeLink(owner: Person, id: string): Promise<void> {
		await this.requireOwner(owner, id);
		await this.surreal.query(surql`UPDATE ${sharedRecord(id)} SET inviteToken = NONE`);
	}

	/** Resolves to the id of the level. */
	join(user: Person, token: string): Promise<string> {
		return this.withLock(async () => {
			const invalid = new RequestError(404, 'This invitation is no longer valid.');
			if (!inviteToken.test(token)) throw invalid;
			const shared = await queryFirst<{ id: RecordId }>(
				this.surreal,
				surql`SELECT id FROM sharedLevel WHERE inviteToken = ${token}`
			);
			if (!shared) throw invalid;
			const id = idOf(shared.id);
			const ownerId = await this.ownerOf(id);
			if (ownerId === user.id) return id;
			const blocked = await blockedRecords(this.surreal, ownerId);
			if (blocked.some((record) => idOf(record) === user.id)) throw invalid;
			await this.addMember(id, user.id);
			return id;
		});
	}

	private async addMember(id: string, userId: string): Promise<void> {
		const members = await this.members(id);
		if (members.some((member) => member.id === userId)) return;
		if (members.length >= liveLimits.members) {
			throw new RequestError(409, `Up to ${liveLimits.members + 1} people can edit a level.`);
		}
		const member = { level: progressRecordOf(id), user: userRecord(userId) };
		await this.surreal.query(surql`CREATE sharedLevelMember CONTENT ${member}`);
		await this.announcePeople(id);
	}

	/** The owner can remove anybody, everybody else themselves. Whoever is removed cannot come back by the link. */
	async removeMember(user: Person, id: string, memberId: string): Promise<void> {
		if (memberId !== user.id) await this.revokeLink(user, id);
		await this.surreal.query(
			surql`DELETE sharedLevelMember WHERE level = ${progressRecordOf(id)}
				AND user = ${userRecord(memberId)}`
		);
		await this.rooms.end(id, 'You no longer edit this level.', memberId);
		await this.announcePeople(id);
	}

	async setCredited(user: Person, id: string, isCredited: boolean): Promise<void> {
		await this.surreal.query(
			surql`UPDATE sharedLevelMember SET isCredited = ${isCredited}
				WHERE level = ${progressRecordOf(id)} AND user = ${userRecord(user.id)}`
		);
		await this.announcePeople(id);
	}

	/** Strangers know as the makers of the level only its owner and those who agreed to be named. */
	async nameToViewers(id: string): Promise<void> {
		const members = (await this.members(id)).filter(({ isCredited }) => isCredited);
		const named = [await this.ownerOf(id), ...members.map((member) => member.id)];
		await this.rooms.withOpen(id, (room) => room.nameToViewers(named));
	}

	private async announcePeople(id: string): Promise<void> {
		await this.nameToViewers(id);
		await this.rooms.announce(id);
	}

	/** Everybody who may change the level, the owner first. */
	async editorsOf(id: string): Promise<string[]> {
		return [await this.ownerOf(id), ...(await this.members(id)).map((member) => member.id)];
	}

	/** So that others can follow what happens in it, also if nobody was invited. */
	openRoom(owner: Person, id: string): Promise<void> {
		return this.withLock(async () => {
			await this.requireOwner(owner, id);
			await this.share(id);
		});
	}

	/** The level is only the owner's again. */
	stop(owner: Person, id: string): Promise<void> {
		return this.withLock(async () => {
			await this.requireOwner(owner, id);
			await this.rooms.save(id);
			const record = progressRecordOf(id);
			await this.surreal.query(surql`DELETE sharedLevelMember WHERE level = ${record}`);
			await this.surreal.query(surql`DELETE ${sharedRecord(id)}`);
			await this.surreal.query(surql`DELETE sharedLevelChange WHERE level = ${record}`);
			await this.rooms.end(id, 'This level is no longer edited together.');
			this.rooms.forget(id);
		});
	}

	/** From now on, the level is changed bit by bit instead of being saved as a whole. */
	private async share(id: string): Promise<void> {
		if (await isShared(this.surreal, id)) return;
		const stored = await queryFirst<{ content: ArrayBuffer; songHash?: string }>(
			this.surreal,
			surql`SELECT content, songHash FROM ${progressRecordOf(id)}`
		);
		if (!stored) throw new RequestError(404, missing);
		if (!stored.songHash) {
			throw new RequestError(
				409,
				'Your account does not have the song, so others could not hear it.'
			);
		}
		const level = recordIfGenerated(await readLevel(new Uint8Array(stored.content)));
		const { content } = await packedContent(shareLevel(level));
		await this.surreal.query(surql`CREATE ${sharedRecord(id)} CONTENT ${{ snapshot: content }}`);
	}

	/**
	 * Names those who agreed on the level that was published from the shared one, which goes on as the place to
	 * work on it. Whoever was named before stays named.
	 */
	async creditOn(owner: Person, publishedId: string, id: string): Promise<void> {
		if (!isProgressId(id) || !(await isShared(this.surreal, id))) return;
		await this.requireOwner(owner, id);
		const credited = (await this.members(id)).filter(({ isCredited }) => isCredited);
		const mappers = credited.map((member) => userRecord(member.id));
		await this.surreal.query(
			surql`UPDATE ${levelRecord(publishedId)} SET mappers = array::union(mappers OR [], ${mappers})
				WHERE owner = ${userRecord(owner.id)}`
		);
		await this.surreal.query(
			surql`UPDATE ${progressRecordOf(id)} SET publishedId = ${publishedId}`
		);
	}

	/** For who no longer wants to be named. */
	async removeCredit(user: Person, publishedId: string): Promise<void> {
		await this.surreal.query(
			surql`UPDATE ${levelRecord(publishedId)} SET mappers -= ${userRecord(user.id)}
				WHERE mappers CONTAINS ${userRecord(user.id)}`
		);
	}

	/** For the deletion of an account, after the levels it owns were deleted. */
	async removeAllOf(userId: string): Promise<void> {
		const user = userRecord(userId);
		await this.surreal.query(surql`DELETE sharedLevelMember WHERE user = ${user}`);
		await this.surreal.query(
			surql`UPDATE level SET mappers -= ${user} WHERE mappers CONTAINS ${user}`
		);
		for (const id of this.rooms.openIds) {
			await this.rooms.end(id, 'This account was deleted.', userId);
			await this.endDeleted(id);
		}
	}

	/** Ends the editing of a level that was deleted. Does nothing if it was not. */
	async endDeleted(id: string): Promise<void> {
		if (await queryFirst(this.surreal, surql`SELECT id FROM ${progressRecordOf(id)}`)) return;
		await this.rooms.end(id, 'This level was deleted.');
		this.rooms.forget(id);
	}
}
