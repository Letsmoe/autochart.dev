/** Between beats and seconds, over the tempo changes of a difficulty. */
import type { BpmEvent } from './model';

interface Segment {
	beat: number;
	seconds: number;
	beatsPerMinute: number;
}

/** Beat 0 is second 0. The given tempo holds until the first change. */
export class TempoMap {
	private segments: Segment[];

	constructor(beatsPerMinute: number, events: readonly BpmEvent[] = []) {
		let latest: Segment = { beat: 0, seconds: 0, beatsPerMinute: usable(beatsPerMinute, 120) };
		this.segments = [latest];
		const changes = [...events].sort((first, second) => first.beat - second.beat);
		for (const change of changes) {
			const beat = Math.max(0, change.beat);
			latest = {
				beat,
				seconds: latest.seconds + ((beat - latest.beat) * 60) / latest.beatsPerMinute,
				beatsPerMinute: usable(change.beatsPerMinute, latest.beatsPerMinute)
			};
			this.segments.push(latest);
		}
	}

	seconds(beat: number): number {
		const segment = this.lastSegment((candidate) => candidate.beat <= beat);
		return segment.seconds + ((beat - segment.beat) * 60) / segment.beatsPerMinute;
	}

	beat(seconds: number): number {
		const segment = this.lastSegment((candidate) => candidate.seconds <= seconds);
		return segment.beat + ((seconds - segment.seconds) * segment.beatsPerMinute) / 60;
	}

	beatsPerMinuteAt(beat: number): number {
		return this.lastSegment((candidate) => candidate.beat <= beat).beatsPerMinute;
	}

	/** The last segment that has begun, or the first one. */
	private lastSegment(hasBegun: (segment: Segment) => boolean): Segment {
		let low = 1;
		let high = this.segments.length;
		while (low < high) {
			const middle = (low + high) >> 1;
			if (hasBegun(this.segments[middle])) {
				low = middle + 1;
			} else {
				high = middle;
			}
		}
		return this.segments[low - 1];
	}
}

function usable(beatsPerMinute: number, fallback: number): number {
	if (beatsPerMinute > 0 && beatsPerMinute < 100_000) {
		return beatsPerMinute;
	}
	return fallback;
}
