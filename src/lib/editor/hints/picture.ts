/** The objects of a hint, set up close to each other for a picture of them. */
import { emptyBeatmap, type Beatmap, type TempoMap, type Wall } from '#lib/level/index.ts';
import type { HintObjects } from './hint';

/** How far apart the first and the last object of a picture stand at most, in metres. */
const deepest = 1.4;
/** How much of a wall is shown before and after the other objects, in metres at the level's speed. */
const wallMargin = 1;

interface Span {
	from: number;
	to: number;
}

function spanOf(places: number[]): Span {
	return { from: Math.min(...places), to: Math.max(...places) };
}

/** Walls can go on for long, so only what is next to the other objects is shown. */
function shownSpan(points: number[], walls: Span[]): Span {
	if (points.length > 0) {
		const { from, to } = spanOf(points);
		return { from: from - wallMargin, to: to + wallMargin };
	}
	const { from, to } = spanOf(walls.map((wall) => wall.from));
	return { from, to: to + deepest };
}

/** With metres instead of beats: how far behind the first object each one stands. */
export function hintPicture(objects: HintObjects, tempo: TempoMap, speed: number): Beatmap {
	const { notes = [], bombs = [], walls = [], chains = [] } = objects;
	const metres = (beat: number) => tempo.seconds(beat) * speed;
	const wallSpans = walls.map(({ beat, duration }) => ({
		from: metres(beat),
		to: metres(beat + duration)
	}));
	const points = [
		...[...notes, ...bombs].map(({ beat }) => metres(beat)),
		...chains.flatMap(({ beat, tailBeat }) => [metres(beat), metres(tailBeat)])
	];
	const shown = shownSpan(points, wallSpans);
	const clipped = wallSpans.map(({ from, to }) => ({
		from: Math.max(shown.from, Math.min(from, shown.to)),
		to: Math.min(shown.to, Math.max(to, shown.from))
	}));
	const whole = spanOf([...points, ...clipped.flatMap(({ from, to }) => [from, to])]);
	const scale = Math.min(1, deepest / Math.max(deepest, whole.to - whole.from));
	const placed = (place: number) => (place - whole.from) * scale;
	const atBeat = <Item extends { beat: number }>(item: Item): Item => ({
		...item,
		beat: placed(metres(item.beat))
	});
	return {
		...emptyBeatmap(),
		notes: notes.map(atBeat),
		bombs: bombs.map(atBeat),
		chains: chains.map((chain) => ({
			...atBeat(chain),
			tailBeat: placed(metres(chain.tailBeat))
		})),
		walls: walls.map((wall, index): Wall => {
			const { from, to } = clipped[index];
			return { ...wall, beat: placed(from), duration: (to - from) * scale };
		})
	};
}
