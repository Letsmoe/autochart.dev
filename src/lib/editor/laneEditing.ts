/**
 * From which side objects come. The files only know turns, which count for all that follows; here they are
 * changed so that only the objects that are meant come from elsewhere. Objects of one beat share their side.
 */
import {
	allowedRotation,
	laneRotations,
	normalizedDegrees,
	type Beatmap,
	type LevelObject,
	type RotationEvent
} from '#lib/level/index.ts';

/** The side at a beat, in degrees clockwise. */
export interface Lane {
	beat: number;
	rotation: number;
}

export function degreesText(degrees: number): string {
	return `${Math.round(degrees * 10) / 10}°`;
}

type Spanning = LevelObject & { tailBeat?: number };

/** As fine as the editor tells beats apart elsewhere. */
function momentOf(beat: number): string {
	return beat.toFixed(3);
}

function playedObjects({ notes, bombs, walls, arcs, chains }: Beatmap): Spanning[] {
	return [...notes, ...bombs, ...walls, ...arcs, ...chains];
}

function endsOf({ beat, tailBeat }: Spanning): number[] {
	if (tailBeat === undefined) {
		return [beat];
	}
	return [beat, tailBeat];
}

const knownBeats = new WeakMap<Beatmap, number[]>();

/** In order, every beat at which the side matters. */
export function beatsOf(beatmap: Beatmap): number[] {
	const known = knownBeats.get(beatmap);
	if (known !== undefined) {
		return known;
	}
	const beats = [...new Set(playedObjects(beatmap).flatMap(endsOf))];
	beats.sort((first, second) => first - second);
	knownBeats.set(beatmap, beats);
	return beats;
}

/** A turn back takes away the turn it undoes. */
function withTurn(events: RotationEvent[], beat: number, degrees: number): RotationEvent[] {
	const index = events.findIndex((event) => event.beat === beat && event.late !== 1);
	if (index < 0) {
		return [{ beat, late: 0, degrees }, ...events];
	}
	const changed = { ...events[index], degrees: events[index].degrees + degrees };
	if (changed.degrees === 0 && changed.unknown === undefined) {
		return events.toSpliced(index, 1);
	}
	return events.with(index, changed);
}

/** Lets what is at the beats of `lanes` come from there, and everything else from where it came. */
export function withLanes(beatmap: Beatmap, lanes: Lane[]): Beatmap {
	const rotationAt = laneRotations(beatmap.rotationEvents);
	const wanted = new Map(lanes.map(({ beat, rotation }) => [momentOf(beat), rotation]));
	let rotationEvents = beatmap.rotationEvents;
	let added = 0;
	for (const beat of beatsOf(beatmap)) {
		const before = rotationAt(beat);
		const rotation = wanted.get(momentOf(beat));
		let difference = 0;
		if (rotation !== undefined) {
			difference = normalizedDegrees(rotation - before);
		}
		if (difference !== added) {
			const degrees = normalizedDegrees(difference - added);
			rotationEvents = withTurn(rotationEvents, beat, degrees);
			added = difference;
		}
	}
	if (rotationEvents === beatmap.rotationEvents) {
		return beatmap;
	}
	const inOrder = [...rotationEvents].sort((first, second) => first.beat - second.beat);
	return { ...beatmap, rotationEvents: inOrder };
}

/** Leaves out the beats of objects that an edit did not touch, as those keep their side. */
function besideResting(before: Beatmap, after: Beatmap, lanes: Lane[]): Lane[] {
	const old = new Set(playedObjects(before));
	const resting = playedObjects(after).filter((item) => old.has(item));
	const taken = new Set(resting.flatMap(endsOf).map(momentOf));
	return lanes.filter(({ beat }) => !taken.has(momentOf(beat)));
}

/** Objects that were moved to other beats, as pairs of before and after, come from the same side as before. */
export function withLanesCarried(
	before: Beatmap,
	after: Beatmap,
	moved: [Spanning, Spanning | undefined][]
): Beatmap {
	if (before.rotationEvents.length === 0) {
		return after;
	}
	const played = new Set(playedObjects(before));
	const rotationAt = laneRotations(before.rotationEvents);
	const lanes = moved.flatMap(([old, next]) => {
		if (next === undefined || next.beat === old.beat || !played.has(old)) {
			return [];
		}
		const ends = endsOf(next);
		return endsOf(old).map((beat, index) => ({ beat: ends[index], rotation: rotationAt(beat) }));
	});
	if (lanes.length === 0) {
		return after;
	}
	return withLanes(after, besideResting(before, after, lanes));
}

function endsOfSelected(beatmap: Beatmap, selection: ReadonlySet<LevelObject>): number[] {
	const selected = playedObjects(beatmap).filter((item) => selection.has(item));
	return [...new Set(selected.flatMap(endsOf))];
}

/** What was mirrored comes from the other side. */
export function withLanesMirrored(
	before: Beatmap,
	after: Beatmap,
	selection: ReadonlySet<LevelObject>
): Beatmap {
	if (before.rotationEvents.length === 0) {
		return after;
	}
	const rotationAt = laneRotations(before.rotationEvents);
	const lanes = endsOfSelected(before, selection).map((beat) => ({
		beat,
		rotation: normalizedDegrees(-rotationAt(beat))
	}));
	return withLanes(after, besideResting(before, after, lanes));
}

/** From where the selected objects come. */
export function lanesOf(beatmap: Beatmap, objects: Iterable<LevelObject>): Lane[] {
	const rotationAt = laneRotations(beatmap.rotationEvents);
	const ends = endsOfSelected(beatmap, new Set(objects));
	return ends.map((beat) => ({ beat, rotation: rotationAt(beat) }));
}

/** Lets what was pasted come from where it was copied. */
export function withLanesPasted(before: Beatmap, after: Beatmap, lanes: Lane[]): Beatmap {
	return withLanes(after, besideResting(before, after, lanes));
}

/** All sides within what the characteristic allows. */
export function withAllowedLanes(beatmap: Beatmap, characteristic: string): Beatmap {
	const rotationAt = laneRotations(beatmap.rotationEvents);
	const lanes = beatsOf(beatmap).map((beat) => ({
		beat,
		rotation: allowedRotation(characteristic, rotationAt(beat))
	}));
	return withLanes(beatmap, lanes);
}

export interface TurnedSelection {
	beatmap: Beatmap;
	/** Notes, bombs and walls that were not selected but are at the same beats. */
	othersCount: number;
}

/** Undefined if that would turn something farther than the characteristic allows. */
export function turnSelected(
	beatmap: Beatmap,
	selection: ReadonlySet<LevelObject>,
	characteristic: string,
	degrees: number
): TurnedSelection | undefined {
	const before = lanesOf(beatmap, selection);
	const lanes = before.map((lane) => ({ ...lane, rotation: lane.rotation + degrees }));
	const isAllowed = lanes.every(({ rotation }, index) => {
		const beyond = allowedRotation(characteristic, rotation) !== normalizedDegrees(rotation);
		// What came from too far to the side may still be turned back
		return !beyond || Math.abs(rotation) < Math.abs(before[index].rotation);
	});
	if (!isAllowed) {
		return undefined;
	}
	const moments = new Set(lanes.map(({ beat }) => momentOf(beat)));
	const { notes, bombs, walls } = beatmap;
	const others = [...notes, ...bombs, ...walls].filter(
		(item) => !selection.has(item) && moments.has(momentOf(item.beat))
	);
	return { beatmap: withLanes(beatmap, lanes), othersCount: others.length };
}

/** Where objects begin to come from another side, which is straight ahead at first. */
export function laneChanges(beatmap: Beatmap): Lane[] {
	if (beatmap.rotationEvents.length === 0) {
		return [];
	}
	const rotationAt = laneRotations(beatmap.rotationEvents);
	let current = 0;
	return beatsOf(beatmap).flatMap((beat) => {
		const rotation = rotationAt(beat);
		if (rotation === current) {
			return [];
		}
		current = rotation;
		return [{ beat, rotation }];
	});
}
