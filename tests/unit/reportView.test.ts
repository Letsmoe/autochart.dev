import { describe, expect, it } from 'vitest';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { reportsFor } from '#lib/server/moderation/reportView.ts';
import type { ReportEntry } from '#lib/shared/catalogue.ts';
import type { Permission } from '#lib/shared/permissions.ts';

function viewer(role: string, permissions: Permission[]): SessionUser {
	const account = { id: 'mia', name: 'Mia', email: 'mia@example.org' };
	return { ...account, emailVerified: true, suspended: false, role, permissions };
}

function report(id: string, subjectOwnerId: string): ReportEntry {
	return {
		id,
		kind: 'level',
		subjectId: 'level',
		subjectTitle: 'Song',
		subjectState: 'visible',
		subjectOwnerId,
		reason: 'other',
		details: '',
		contactAddress: 'reporter@example.org',
		createdAt: '2026-12-27T10:00:00Z'
	};
}

const reports = [report('own', 'mia'), report('foreign', 'ben')];

describe('the report queue', () => {
	it('keeps reports about moderators and mail addresses from them', () => {
		const seen = reportsFor(viewer('moderator', ['reports']), reports);
		expect(seen.map(({ id }) => id)).toEqual(['foreign']);
		expect(seen[0].contactAddress).toBeUndefined();
	});

	it('shows mail addresses with the right to see them', () => {
		const [seen] = reportsFor(viewer('moderator', ['reports', 'addresses']), reports);
		expect(seen.contactAddress).toBe('reporter@example.org');
	});

	it('shows everything to full admins', () => {
		expect(reportsFor(viewer('admin', []), reports)).toEqual(reports);
	});
});
