import { services } from '#lib/server/app.ts';

/** An account's strikes and the rule for them, for its settings and the admins. */
export async function strikesView(userId: string) {
	const { takedowns, settings } = services();
	const { strikeLimit, strikeDays } = settings.takedownRules;
	const strikes = await takedowns.strikesOf(userId);
	return {
		limit: strikeLimit,
		days: strikeDays,
		list: strikes.map(({ id, reason, createdAt, revoked, counts }) => ({
			id,
			reason,
			createdAt: createdAt.toISOString(),
			revoked,
			counts
		}))
	};
}
