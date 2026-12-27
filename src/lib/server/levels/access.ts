import { may, type SessionUser } from '#lib/server/auth/guards.ts';
import { concernsThemselves } from '#lib/shared/permissions.ts';
import type { LevelRow } from './levelRecords';

export function isOwner(level: LevelRow, user: SessionUser | undefined): boolean {
	return user !== undefined && level.ownerId === user.id;
}

/**
 * A notice is about the song or the cover, so the charts of a taken down level stay their maker's to edit. The
 * files a notice can be about do not go along.
 */
export function canEditCharts(level: LevelRow, user: SessionUser | undefined): boolean {
	if (!level.takenDown || !isOwner(level, user)) return false;
	return level.moderation !== 'removed' && !level.ownerSuspended;
}

/** A moderator's rights do not open their own removed or taken down levels. */
function seesAsStaff(level: LevelRow, user: SessionUser | undefined): boolean {
	if (concernsThemselves(user, level.ownerId)) return false;
	return may(user, 'levels') || may(user, 'reports');
}

/** Drafts and hidden levels are the owner's; removed and taken down ones are left to staff. */
export function canView(level: LevelRow, user: SessionUser | undefined): boolean {
	if (seesAsStaff(level, user)) return true;
	if (level.takenDown) return false;
	if (level.moderation === 'removed' || level.ownerSuspended) return false;
	if (isOwner(level, user)) return true;
	return level.moderation === 'visible' && level.visibility !== 'draft';
}
