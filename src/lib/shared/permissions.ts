/** What admins can let moderators do. Admins may do everything, and only they give out rights. */
import type { ReportKind } from './catalogue';

export const permissions = {
	reports: { label: 'Reports', hint: 'Read reports, dismiss and reopen them' },
	levels: { label: 'Levels', hint: 'Find all levels; hide, remove and restore them' },
	models: {
		label: 'Sabers and shapes',
		hint: 'Hide, remove and restore them, patterns and stages'
	},
	comments: { label: 'Comments', hint: 'Delete the comments of others' },
	playlists: { label: 'Playlists', hint: 'Hide, remove and restore them' },
	profiles: {
		label: 'Profiles',
		hint: 'Remove pictures and bios, stop featuring players'
	},
	scores: {
		label: 'Rankings',
		hint: 'Check levels and plays, exclude players'
	},
	songs: { label: 'Blocked songs', hint: 'Block songs, unblock them, search by sound' },
	accounts: { label: 'Accounts', hint: 'Find accounts and see their uploads' },
	addresses: { label: 'Mail addresses', hint: 'See and search the mail addresses of accounts' },
	statistics: {
		label: 'Statistics',
		hint: 'Site numbers and the activity of each account'
	},
	strikes: { label: 'Strikes', hint: 'Give strikes and take them back' },
	suspensions: { label: 'Suspensions', hint: 'Suspend accounts and lift suspensions' },
	takedowns: {
		label: 'Copyright notices',
		hint: 'Decide on notices, including personal data in them'
	},
	log: { label: 'Log', hint: 'Read what moderators and admins decided' }
} satisfies Record<string, { label: string; hint: string }>;

export type Permission = keyof typeof permissions;

export const allPermissions = Object.keys(permissions) as Permission[];

/** Rights that are of no use without the one to see accounts. */
export const aboutAccounts: Permission[] = ['addresses', 'statistics', 'strikes', 'suspensions'];

/** The right to act on what a report is about. */
export const reportDecisionRights: Record<ReportKind, Permission> = {
	level: 'levels',
	openLevel: 'levels',
	saber: 'models',
	shape: 'models',
	profile: 'profiles',
	playlist: 'playlists',
	pattern: 'models',
	stage: 'models'
};

/** The known ones among `names`, once each and in the usual order, with those they need. */
export function completePermissions(names: string[]): Permission[] {
	const needsAccounts = aboutAccounts.some((permission) => names.includes(permission));
	return allPermissions.filter(
		(permission) => names.includes(permission) || (permission === 'accounts' && needsAccounts)
	);
}

export const roles = ['user', 'moderator', 'admin'] as const;
export type Role = (typeof roles)[number];

export const roleLabels: Record<Role, string> = {
	user: 'Ordinary account',
	moderator: 'Limited rights',
	admin: 'Full admin'
};

interface RightsHolder {
	role: string;
	/** Of a moderator. */
	permissions?: Permission[];
}

export function holdsPermission(holder: RightsHolder | undefined, permission: Permission): boolean {
	if (!holder) return false;
	if (holder.role === 'admin') return true;
	if (holder.role !== 'moderator' || !holder.permissions) return false;
	return holder.permissions.includes(permission);
}

/** Admins and moderators. */
export function isStaff(holder: { role: string } | undefined): boolean {
	if (!holder) return false;
	return holder.role === 'admin' || holder.role === 'moderator';
}

/** Moderators do not decide on what is theirs. */
export function concernsThemselves(
	holder: { id: string; role: string } | undefined,
	ownerId: string | undefined
): boolean {
	return holder?.role === 'moderator' && holder.id === ownerId;
}

/** Whether strikes and suspensions of `account` are closed to `holder`: moderators leave staff alone. */
export function isOutOfReach(
	holder: { id: string; role: string } | undefined,
	account: { id: string; role: string }
): boolean {
	if (holder?.role !== 'moderator') return false;
	return holder.id === account.id || isStaff(account);
}
