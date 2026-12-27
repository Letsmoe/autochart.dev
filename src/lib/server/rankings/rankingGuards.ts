/** Who may look after the rankings and who may read the activity log. Pages and actions check nothing else. */
import { requirePermission, type SessionUser } from '#lib/server/auth/guards.ts';

/** For the verification queue, removing plays and excluding players. */
export function requireRankingModerator(locals: App.Locals): SessionUser {
	return requirePermission(locals, 'scores');
}

/** For the activity log and the statistics of accounts. */
export function requireActivityReader(locals: App.Locals): SessionUser {
	return requirePermission(locals, 'statistics');
}
