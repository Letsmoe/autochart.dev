/** Versions of levels, as the browser and the server know them. */
import { progressPath } from './levelsInProgress';

/**
 * Why a version was kept: by somebody's wish, as a session or a longer stretch of work began, before a large
 * change, or before going back to another one.
 */
export const versionReasons = ['named', 'session', 'change', 'restore'] as const;
export type VersionReason = (typeof versionReasons)[number];

export interface VersionSummary {
	id: string;
	/** Empty unless somebody gave it one. */
	name: string;
	reason: VersionReason;
	/** Milliseconds since 1970. */
	createdAt: number;
	noteCount: number;
	contentBytes: number;
}

export const versionLimits = {
	/** Of one version. */
	contentBytes: 5_000_000,
	/** Of all versions of one level. */
	bytesPerLevel: 10_000_000,
	automaticPerLevel: 25,
	/** So many of the newest automatic ones are all kept; of the older ones, one of each day. */
	newestAutomatic: 10,
	namedPerLevel: 20,
	nameLength: 60
};

export function versionsPath(progressId: string): string {
	return `${progressPath}/${encodeURIComponent(progressId)}/versions`;
}

export function publishedVersionsPath(levelId: string): string {
	return `/api/levels/${encodeURIComponent(levelId)}/versions`;
}
