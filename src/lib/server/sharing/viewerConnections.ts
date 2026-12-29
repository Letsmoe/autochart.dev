/** The open connections of those who watch, within limits. Who they are is known only while they are here. */
import { RequestError } from '#lib/server/requestError.ts';
import { viewerLimits } from '#lib/shared/openLevels.ts';
import type { Viewer } from './crowd';
import { eventStream } from './eventStream';
import type { Room } from './room';

interface Arrival {
	/** The network address. */
	address: string;
	blocked: ReadonlySet<string>;
	/** What the browser has already, or -1. */
	revision: number;
	/** Whether the level may still be watched, asked again once the viewer is counted in. */
	isStillOpen: () => Promise<boolean>;
}

export class ViewerConnections {
	private readonly countByAddress = new Map<string, number>();
	private total = 0;

	open(room: Room, arrival: Arrival): Response {
		this.assertPlace(room, arrival.address);
		this.count(arrival.address, 1);
		return eventStream(({ write, close }) => {
			const viewer: Viewer = { blocked: arrival.blocked, write, close };
			// After the stream knows what to do at its end
			queueMicrotask(() => room.watch(viewer, arrival.revision));
			void this.closeUnlessOpen(viewer, arrival);
			return () => {
				this.count(arrival.address, -1);
				room.crowd.leave(viewer);
			};
		});
	}

	/** Whoever arrived while the viewers were sent away would otherwise stay. */
	private async closeUnlessOpen(viewer: Viewer, { isStillOpen }: Arrival): Promise<void> {
		const isOpen = await isStillOpen().catch(() => false);
		if (!isOpen) viewer.close();
	}

	private assertPlace(room: Room, address: string): void {
		if ((this.countByAddress.get(address) || 0) >= viewerLimits.perAddress) {
			throw new RequestError(429, 'You are watching too often at once. Close another tab.');
		}
		if (room.crowd.size >= viewerLimits.perLevel || this.total >= viewerLimits.altogether) {
			throw new RequestError(429, 'Too many people are watching. Try again later.');
		}
	}

	private count(address: string, change: number): void {
		this.total += change;
		const count = (this.countByAddress.get(address) || 0) + change;
		if (count > 0) this.countByAddress.set(address, count);
		else this.countByAddress.delete(address);
	}
}
