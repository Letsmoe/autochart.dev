/** How busy a level is over the length of its song, for the picture behind the seek bar. */

/** Lowest bar, so that quiet parts still show as part of the song. */
const quietShare = 0.08;

/** One value from 0 to 1 per bar; the busiest part of the song is 1. */
export function noteDensity(
	noteSeconds: readonly number[],
	durationSeconds: number,
	barCount: number
): number[] {
	const counts = new Array<number>(barCount).fill(0);
	if (durationSeconds <= 0) return counts;
	for (const seconds of noteSeconds) {
		const bar = Math.floor((seconds / durationSeconds) * barCount);
		counts[Math.min(barCount - 1, Math.max(0, bar))] += 1;
	}
	const most = Math.max(1, ...counts);
	return counts.map((count) => count / most);
}

/** An SVG path of rounded bars, one unit wide each, that stand on the lower edge of a picture 1 high. */
export function densityPath(density: readonly number[]): string {
	return density
		.map((share, index) => {
			const height = Math.max(quietShare, share);
			return `M${index + 0.15} 1V${(1 - height).toFixed(3)}H${index + 0.85}V1Z`;
		})
		.join('');
}
