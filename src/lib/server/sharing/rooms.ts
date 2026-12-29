/** The shared levels that somebody has open. The site runs as one process, so it knows all of them. */
import { surql, type Surreal } from 'surrealdb';
import { queryRows } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { storedForm } from '#lib/server/levels/levelsInProgress.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { thumbnailOf } from '#lib/server/songs/mediaTools.ts';
import { ToolFailure } from '#lib/server/songs/runTool.ts';
import { progressLimits } from '#lib/shared/levelsInProgress.ts';
import type { SharedLevel } from '#lib/sharing/sharedLevel.ts';
import type { RecordId } from 'surrealdb';
import { Room, type ChangeNotice } from './room';
import { progressRecordOf } from './sharedRecords';

/** For lists; a level does without it. */
async function smallCover(cover: Uint8Array | undefined): Promise<Uint8Array | undefined> {
	if (!cover) return undefined;
	try {
		const small = await thumbnailOf(cover);
		if (small.length <= progressLimits.coverBytes) return small;
	} catch (error) {
		if (!(error instanceof ToolFailure)) throw error;
	}
	return undefined;
}

export class Rooms {
	private readonly rooms = new Map<string, Promise<Room | undefined>>();
	/** The covers that were made small last, by level. */
	private readonly covers = new Map<string, string>();

	constructor(
		private readonly surreal: Surreal,
		/** For every change, before a room takes it over. */
		private readonly noticeChange: ChangeNotice = () => Promise.resolve()
	) {}

	get openIds(): string[] {
		return [...this.rooms.keys()];
	}

	/** Refuses with 404 if the level is not shared. */
	async open(id: string): Promise<Room> {
		const room = await this.find(id);
		if (!room) throw new RequestError(404, 'This level is no longer edited together.');
		return room;
	}

	private async find(id: string): Promise<Room | undefined> {
		const opening = this.rooms.get(id) || Room.open(this.surreal, id, this.noticeChange);
		this.rooms.set(id, opening);
		try {
			const room = await opening;
			if (!room) this.rooms.delete(id);
			return room;
		} catch (error) {
			this.rooms.delete(id);
			throw error;
		}
	}

	/** Undefined if nobody has it open. */
	private async known(id: string): Promise<Room | undefined> {
		return this.rooms.get(id);
	}

	/** Writes the level as it is now to where unfinished levels are kept. */
	async save(id: string): Promise<void> {
		const room = await this.find(id);
		await room?.save((shared) => this.write(id, shared));
	}

	private async write(id: string, { level, tree }: SharedLevel): Promise<void> {
		const stored = await storedForm(level);
		if (stored.content.length > progressLimits.contentBytes) {
			throw new RequestError(413, 'The level is too large to be kept here.');
		}
		const changes: Record<string, unknown> = { ...stored, updatedAt: new Date() };
		if (this.covers.get(id) !== tree.cover) {
			changes.cover = await smallCover(level.files.get(level.info.coverFileName));
			this.covers.set(id, tree.cover);
		}
		await this.surreal.query(
			surql`UPDATE ${progressRecordOf(id)} MERGE ${changes} RETURN NONE;
				UPDATE ${progressRecordOf(id)} SET revision += 1 RETURN NONE`
		);
	}

	/** Tells everybody in the level that something about its people was changed. */
	async announce(id: string): Promise<void> {
		const room = await this.known(id);
		room?.sendAll({ kind: 'sharing' });
	}

	/** Ends the connections of an account to a level, or everybody's. */
	async end(id: string, message: string, userId?: string): Promise<void> {
		const room = await this.known(id);
		room?.end(message, userId);
	}

	/** The levels that somebody edits right now, with the number of viewers. */
	async live(): Promise<Map<string, number>> {
		const live = new Map<string, number>();
		for (const [id, opening] of this.rooms) {
			const room = await opening;
			if (room && room.connected.length > 0) live.set(id, room.crowd.size);
		}
		return live;
	}

	/** Tells a room something, if the level is open. */
	async withOpen(id: string, tell: (room: Room) => void): Promise<void> {
		const room = await this.known(id);
		if (room) tell(room);
	}

	forget(id: string): void {
		this.rooms.delete(id);
		this.covers.delete(id);
	}

	/** Ends the connections of accounts that were suspended, and writes down what nobody has open any more. */
	async runJob(): Promise<void> {
		for (const [id, opening] of this.rooms) {
			const room = await opening;
			if (!room) continue;
			await this.endSuspended(room);
			if (room.connected.length > 0) continue;
			await this.save(id);
			if (room.isEmpty) this.forget(id);
		}
	}

	private async endSuspended(room: Room): Promise<void> {
		const users = [...new Set(room.connected.map(({ userId }) => userId))].map(userRecord);
		if (users.length === 0) return;
		const suspended = await queryRows<RecordId>(
			this.surreal,
			surql`SELECT VALUE id FROM ${users} WHERE suspended = true`
		);
		suspended.forEach((user) => room.end('This account is suspended.', idOf(user)));
	}

	/** Before the server stops. All changes are stored already; the browsers connect to the next one. */
	async closeConnections(): Promise<void> {
		for (const opening of this.rooms.values()) {
			const room = await opening;
			room?.connected.forEach(({ close }) => close());
			room?.crowd.closeAll();
		}
	}
}
