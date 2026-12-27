/** The points of the site. The page `/rankings/how-it-works` shows these same numbers. */

export const groovePerStar = 40;
export const shareOfNextPlay = 0.965;

/** Accuracy and the factor it gives; straight lines in between. */
export const accuracyCurve: readonly (readonly [number, number])[] = [
	[0.5, 0],
	[0.6, 0.18],
	[0.7, 0.36],
	[0.8, 0.58],
	[0.85, 0.7],
	[0.9, 0.85],
	[0.93, 0.97],
	[0.95, 1.08],
	[0.97, 1.25],
	[0.98, 1.38],
	[0.99, 1.58],
	[1, 1.9]
];

export function accuracyFactor(accuracy: number): number {
	const next = accuracyCurve.findIndex(([known]) => accuracy <= known);
	if (next === 0) return 0;
	if (next === -1) return accuracyCurve[accuracyCurve.length - 1][1];
	const [lowAccuracy, lowFactor] = accuracyCurve[next - 1];
	const [highAccuracy, highFactor] = accuracyCurve[next];
	const share = (accuracy - lowAccuracy) / (highAccuracy - lowAccuracy);
	return lowFactor + share * (highFactor - lowFactor);
}

function roundedToHundredths(value: number): number {
	return Math.round(value * 100) / 100;
}

export function grooveOf(stars: number, accuracy: number): number {
	return roundedToHundredths(stars * groovePerStar * accuracyFactor(accuracy));
}

/** The best play counts in full, each further one a little less. */
export function totalGroove(plays: number[]): number {
	const sorted = [...plays].sort((first, second) => second - first);
	return roundedToHundredths(
		sorted.reduce((sum, groove, index) => sum + groove * shareOfNextPlay ** index, 0)
	);
}
