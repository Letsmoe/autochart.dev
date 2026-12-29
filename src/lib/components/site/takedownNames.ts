/** How pages name each state of a takedown notice. */
import { kindNames, type PublishedKind } from '#lib/shared/catalogue.ts';

const noticeStatusNames = {
	unconfirmed: 'Waiting for confirmation',
	held: 'Waiting for a check by the operator',
	active: 'Level taken down',
	countered: 'Answered with a counter-notice',
	upheld: 'Upheld, level stays down',
	restored: 'Level restored',
	withdrawn: 'Withdrawn by the sender',
	rejected: 'Rejected by the operator',
	expired: 'Not confirmed in time'
};

export type NoticeStatusKey = keyof typeof noticeStatusNames;

const otherNames = { openLevel: 'Unfinished level', saber: 'Saber', shape: 'Shape' };

/** `kind` is what the notice is about. */
export function noticeStatusName(status: NoticeStatusKey, kind: PublishedKind): string {
	if (kind === 'level') return noticeStatusNames[status];
	const names: Record<NoticeStatusKey, string> = {
		...noticeStatusNames,
		active: `${otherNames[kind]} taken down`,
		upheld: `Upheld, ${kindNames[kind]} stays down`,
		restored: `${otherNames[kind]} restored`
	};
	return names[status];
}
