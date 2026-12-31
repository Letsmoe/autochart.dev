/** Which step of the tour is shown, and whether this browser has seen it. */

export const tutorialSeenKey = 'editor-tutorial-seen';

export class Tour {
	/** Of the shown step; undefined while there is no tour. */
	index = $state<number>();
	/** Gone through to the last step, not left before. */
	isFinished = $state(false);
	/** The way of the last move, which a skipped step continues. */
	private heading: 1 | -1 = 1;

	constructor(
		readonly length: number,
		/** Under which the browser remembers that it was seen. */
		private readonly seenKey = tutorialSeenKey
	) {}

	get isRunning(): boolean {
		return this.index !== undefined;
	}

	start(): void {
		this.heading = 1;
		this.isFinished = false;
		this.index = 0;
	}

	startOnFirstVisit(storage: Pick<Storage, 'getItem' | 'setItem'>): void {
		if (storage.getItem(this.seenKey)) {
			return;
		}
		this.startAsLesson(storage);
	}

	/** Even if it was seen, and it won't open by itself later. */
	startAsLesson(storage: Pick<Storage, 'setItem'>): void {
		storage.setItem(this.seenKey, 'yes');
		this.start();
	}

	/** Past the last step the tour ends. */
	next(): void {
		this.heading = 1;
		this.move();
	}

	back(): void {
		this.heading = -1;
		this.move();
	}

	/** For a step whose target is not on the page. */
	skipStep(): void {
		if (this.index === 0) {
			this.heading = 1;
		}
		this.move();
	}

	leave(): void {
		this.index = undefined;
	}

	private move(): void {
		if (this.index === undefined) {
			return;
		}
		const index = Math.max(0, this.index + this.heading);
		if (index >= this.length) {
			this.isFinished = true;
			this.leave();
			return;
		}
		this.index = index;
	}
}
