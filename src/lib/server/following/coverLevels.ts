import type { CoverLevel } from '#lib/shared/following.ts';

export interface CoverRow {
	id: string;
	title: string;
	coverHash?: string;
}

/** Only for listable levels, whose covers anybody may load. */
export function coverLevelOf({ id, title, coverHash }: CoverRow): CoverLevel {
	if (!coverHash) return { id, title, coverAddress: '' };
	return { id, title, coverAddress: `/api/files/${coverHash}.jpg` };
}
