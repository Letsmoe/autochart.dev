/** Brings browsers and rooms together, within limits. */
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { liveLimits } from '#lib/shared/liveEditing.ts';
import { eventStream } from './eventStream';
import type { Connection, Room } from './room';
import type { Rooms } from './rooms';

interface Arrival {
	client: string;
	/** What the browser has already, or -1. */
	revision: number;
	blocked?: ReadonlySet<string>;
}

export class LiveConnections {
	private readonly countByUser = new Map<string, number>();

	constructor(private readonly rooms: Rooms) {}

	async open(user: SessionUser, id: string, arrival: Arrival): Promise<Response> {
		const room = await this.rooms.open(id);
		this.assertRoom(user, room, arrival);
		this.count(user.id, 1);
		return eventStream((sink) => {
			const { client, blocked } = arrival;
			const connection: Connection = { client, userId: user.id, blocked, ...sink };
			const person = {
				client: arrival.client,
				userId: user.id,
				name: user.name,
				color: room.colorFor(user.id)
			};
			void room.enter(connection, person, arrival.revision);
			return () => {
				this.count(user.id, -1);
				room.leave(connection);
			};
		});
	}

	private assertRoom(user: SessionUser, room: Room, { client }: Arrival): void {
		if (!room.isTabOf(client, user.id)) {
			throw new RequestError(403, 'This is not your editor.');
		}
		const isAgain = room.connected.some((connection) => connection.client === client);
		if (isAgain) return;
		const open = this.countByUser.get(user.id) || 0;
		if (open >= liveLimits.connectionsPerUser) {
			throw new RequestError(429, 'You have this level open too many times. Close another tab.');
		}
		if (room.connected.length >= liveLimits.connectionsPerLevel) {
			throw new RequestError(429, 'Too many people have this level open.');
		}
	}

	private count(userId: string, change: number): void {
		const count = (this.countByUser.get(userId) || 0) + change;
		if (count <= 0) {
			this.countByUser.delete(userId);
			return;
		}
		this.countByUser.set(userId, count);
	}
}
