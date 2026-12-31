/**
 * Where the parts of a pattern lie in its preview, in the units of the view box: the 4×3 grid on the left,
 * from 0 to 72, and the columns seen from above on the right, with time from 80 to 232.
 */
import type { PatternContent } from '#lib/shared/patterns.ts';

interface Point {
	x: number;
	y: number;
}

const timeLeft = 80;
const timeWidth = 152;
const secondsPerBeat = 0.4;
const shortestLoop = 1.6;
const laneHeight = 14;
const lanesTop = 13;

export function beatsOf({ notes, bombs, walls, arcs, chains }: PatternContent): number {
	const ends = [
		...[...notes, ...bombs].map(({ beat }) => beat + 0.5),
		...walls.map(({ beat, duration }) => beat + duration),
		...[...arcs, ...chains].map(({ tailBeat }) => tailBeat + 0.5)
	];
	return Math.max(1, ...ends);
}

export function previewOf(content: PatternContent) {
	const beats = beatsOf(content);
	const seconds = Math.max(shortestLoop, beats * secondsPerBeat);
	const timeX = (beat: number) => timeLeft + 6 + (beat / beats) * (timeWidth - 12);
	const delayOf = (beat: number) => (beat / beats) * seconds;
	// The upper rows lie a little higher, so that stacked notes can be told apart
	const laneY = (column: number, row: number) => lanesTop + column * laneHeight - (row - 1) * 2.5;
	const frontOf = (column: number, row: number) => ({ x: 10 + column * 18, y: 52 - row * 18 });

	const placed = (item: { beat: number; x: number; y: number }) => ({
		delay: delayOf(item.beat),
		front: frontOf(item.x, item.y),
		above: { x: timeX(item.beat), y: laneY(item.x, item.y) }
	});
	const objects: {
		delay: number;
		front: Point;
		above: Point;
		color?: number;
		direction: number;
	}[] = [
		...content.bombs.map((item) => ({ ...placed(item), color: undefined, direction: 8 })),
		...content.notes.map((item) => ({
			...placed(item),
			color: item.color,
			direction: item.direction
		}))
	];
	const walls = content.walls.map(({ beat, duration, x, y, width, height }) => {
		const rows = Math.min(height, 5 - y);
		return {
			delay: delayOf(beat),
			front: {
				x: 2 + x * 18,
				y: Math.max(8, 62 - (y + rows) * 18),
				width: width * 18 - 2,
				height: Math.min(54, rows * 18 - 2)
			},
			above: {
				x: timeX(beat),
				y: lanesTop + x * laneHeight - laneHeight / 2,
				width: (duration / beats) * (timeWidth - 12),
				height: width * laneHeight
			}
		};
	});
	const arcs = content.arcs.map((arc) => {
		const [startX, endX] = [timeX(arc.beat), timeX(arc.tailBeat)];
		const [startY, endY] = [laneY(arc.x, arc.y), laneY(arc.tailX, arc.tailY)];
		const middle = (startX + endX) / 2;
		const bend = (row: number) => (row - 1) * 9;
		const path = `M${startX} ${startY}C${middle} ${startY - bend(arc.y)} ${middle} ${endY - bend(arc.tailY)} ${endX} ${endY}`;
		return { color: arc.color, path };
	});
	const links = content.chains.flatMap((chain) =>
		[1, 2, 3].map((step) => ({
			color: chain.color,
			x: timeX(chain.beat) + step * 4,
			y: laneY(chain.x, chain.y) + (step / 3) * (chain.tailX - chain.x) * laneHeight
		}))
	);
	return { seconds, objects, walls, arcs, links };
}
