/** Rounded down, so that a share just below a limit does not read as if it had reached it. */
export function wholePercent(share: number): number {
	return Math.floor(share * 100 + 1e-9);
}
