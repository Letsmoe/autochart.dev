import { describe, expect, it } from 'vitest';
import { cutRectangle, swingAlong, type Point } from './cutGeometry';

const size = { width: 200, height: 100 };
const middle = { x: 100, y: 50 };

function areaOf(polygon: Point[]): number {
	const doubled = polygon.reduce((sum, corner, index) => {
		const next = polygon[(index + 1) % polygon.length];
		return sum + corner.x * next.y - next.x * corner.y;
	}, 0);
	return Math.abs(doubled) / 2;
}

/** Where the tip is when the blade has an angle. */
function tipOf(swing: ReturnType<typeof swingAlong>, degrees: number): Point {
	const angle = (degrees * Math.PI) / 180;
	const { pivot, reach } = swing;
	return { x: pivot.x + Math.cos(angle) * reach, y: pivot.y + Math.sin(angle) * reach };
}

describe('cutting a rectangle', () => {
	it('splits it in two halves along the direction of the blade', () => {
		const cut = cutRectangle(size, middle, { x: 5, y: 0 });

		expect(cut.from).toEqual({ x: 0, y: 50 });
		expect(cut.to).toEqual({ x: 200, y: 50 });
		expect(cut.halves.map(areaOf)).toEqual([10_000, 10_000]);
		// The second half is the one the normal points to
		expect(cut.halves[1].every((corner) => corner.y >= 50)).toBe(true);
	});

	it('loses nothing in whatever direction, and leaves no slivers', () => {
		for (let degrees = 0; degrees < 360; degrees += 15) {
			const angle = (degrees * Math.PI) / 180;
			const direction = { x: Math.cos(angle), y: Math.sin(angle) };
			const [first, second] = cutRectangle(size, { x: 0, y: 0 }, direction).halves.map(areaOf);
			expect(first + second).toBeCloseTo(20_000);
			expect(Math.min(first, second)).toBeGreaterThan(3000);
		}
	});

	it('takes the diagonal of the logo without a direction', () => {
		const cut = cutRectangle({ width: 100, height: 100 }, { x: 50, y: 50 }, { x: 0, y: 0 });

		expect(cut.from.x).toBeCloseTo(0);
		expect(cut.from.y).toBeCloseTo(100);
		expect(cut.to.x).toBeCloseTo(100);
		expect(cut.to.y).toBeCloseTo(0);
	});
});

describe('the swing of the katana', () => {
	const cuts: [Point, Point][] = [
		[
			{ x: 0, y: 100 },
			{ x: 200, y: 0 }
		],
		[
			{ x: 200, y: 50 },
			{ x: 0, y: 50 }
		],
		[
			{ x: 100, y: 0 },
			{ x: 100, y: 100 }
		]
	];

	it.each(cuts)('moves the tip along the cut from %o to %o', (from, to) => {
		const swing = swingAlong(from, to, 'right');
		const start = tipOf(swing, swing.fromAngle);
		const end = tipOf(swing, swing.toAngle);

		const along = (end.x - start.x) * (to.x - from.x) + (end.y - start.y) * (to.y - from.y);
		expect(along).toBeGreaterThan(0);
	});

	it('comes from the side of the hand at upright cuts', () => {
		const [from, to] = cuts[2];

		expect(swingAlong(from, to, 'right').pivot.x).toBeGreaterThan(100);
		expect(swingAlong(from, to, 'left').pivot.x).toBeLessThan(100);
	});
});
