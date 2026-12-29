/** Fixed windows in memory, for the single app server. Better Auth limits its own routes. */
export class RateLimiter {
	private readonly windows = new Map<string, { count: number; endsAt: number }>();

	constructor(
		private readonly maximum: number,
		private readonly windowMilliseconds: number
	) {}

	/** Counts one attempt, or as many as `amount` says, and tells whether that is within the limit. */
	allow(key: string, now: number = Date.now(), amount = 1): boolean {
		this.forgetExpired(now);
		const current = this.windows.get(key);
		if (!current || current.endsAt <= now) {
			this.windows.set(key, { count: amount, endsAt: now + this.windowMilliseconds });
			return amount <= this.maximum;
		}
		current.count += amount;
		return current.count <= this.maximum;
	}

	private forgetExpired(now: number) {
		if (this.windows.size < 10_000) return;
		for (const [key, window] of this.windows) {
			if (window.endsAt <= now) this.windows.delete(key);
		}
	}
}
