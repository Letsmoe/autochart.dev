/** Where the values of a weekly chart go. */

const steps = [0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20];
const mostGaps = 3;

export interface Scale {
	/** So that small differences do not look large. */
	leastSpan: number;
	/** The highest value there can be. */
	most: number;
}

function boundsOf(values: number[], { leastSpan, most }: Scale): [number, number] {
	const missing = Math.max(0, leastSpan - (Math.max(...values) - Math.min(...values)));
	const highest = Math.min(most, Math.max(...values) + missing / 2);
	const lowest = Math.min(Math.min(...values), highest - leastSpan);
	return [Math.max(0, lowest), highest];
}

/** Round numbers around all values; the axis need not start at 0 for lines. */
export function ticksFor(values: number[], scale: Scale): number[] {
	const [lowest, highest] = boundsOf(values, scale);
	const step = steps.find((candidate) => (highest - lowest) / candidate <= mostGaps) || 50;
	const first = Math.floor(lowest / step + 1e-9);
	const last = Math.max(first + 1, Math.ceil(highest / step - 1e-9));
	return Array.from({ length: last - first + 1 }, (_, index) =>
		Number(((first + index) * step).toFixed(3))
	);
}

/** The line through the points that follow each other; a week without a value leaves a gap. */
export function linePath(points: ({ x: number; y: number } | undefined)[]): string {
	return points
		.map((point, index) => {
			if (!point) return '';
			let command = 'L';
			if (!points[index - 1]) command = 'M';
			return `${command}${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
		})
		.join('');
}
