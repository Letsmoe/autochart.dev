/** 95 % confidence */
const z = 1.96;

/**
 * Lower bound of the Wilson score interval: the share of up ratings that can be relied on, so a
 * few votes do not beat many good ones.
 */
export function ratingScore(upCount: number, downCount: number): number {
	const total = upCount + downCount;
	if (total === 0) return 0;
	const share = upCount / total;
	const centre = share + (z * z) / (2 * total);
	const margin = z * Math.sqrt((share * (1 - share) + (z * z) / (4 * total)) / total);
	return (centre - margin) / (1 + (z * z) / total);
}
