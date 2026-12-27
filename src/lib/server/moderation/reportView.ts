import { may, type SessionUser } from '#lib/server/auth/guards.ts';
import type { ReportEntry } from '#lib/shared/catalogue.ts';
import { concernsThemselves } from '#lib/shared/permissions.ts';

/** Moderators do not learn who reported them, and see mail addresses only with the right to. */
export function reportsFor(viewer: SessionUser, reports: ReportEntry[]): ReportEntry[] {
	const visible = reports.filter((report) => !concernsThemselves(viewer, report.subjectOwnerId));
	if (may(viewer, 'addresses')) return visible;
	return visible.map((report) => ({ ...report, contactAddress: undefined }));
}
