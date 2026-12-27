/** Leaves out frames on fast monitors, where drawing each of them only costs power. */
export const mostFramesPerSecond = 90;

/** Frames come a little early or late; without it, a monitor of just the limit would lose some. */
const toleranceMilliseconds = 1;

export class FrameLimit {
	private dueAt = 0;

	constructor(private readonly framesPerSecond = mostFramesPerSecond) {}

	/** Whether to draw the frame that begins at `now`. */
	allows(now: number): boolean {
		if (now < this.dueAt - toleranceMilliseconds) {
			return false;
		}
		// Counted from when the frame was due, so that the rate is met on average
		this.dueAt = Math.max(this.dueAt + 1000 / this.framesPerSecond, now);
		return true;
	}
}
