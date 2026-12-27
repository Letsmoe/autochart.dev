export function formatPercent(share: number): string {
	return `${(Math.floor(share * 10_000) / 100).toFixed(2)}%`;
}

export function formatGroove(groove: number): string {
	return Math.round(groove).toLocaleString('en');
}
