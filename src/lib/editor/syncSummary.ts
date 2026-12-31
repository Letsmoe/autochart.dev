/** The state of all linked headsets in one, for the button in the header. */
import type { LevelSync } from '#lib/shared/headsets.ts';

export interface SyncSummary {
	/** Whether at least one headset has the level as it is now. */
	isCurrent: boolean;
	text: string;
}

export function summaryOf(sync: LevelSync | undefined, isSaved: boolean): SyncSummary {
	if (!isSaved)
		return { isCurrent: false, text: 'Your latest changes are not on your headset yet' };
	if (sync === undefined) return { isCurrent: false, text: 'Checking your headset…' };
	const total = sync.headsets.length;
	const current = sync.headsets.filter(({ state }) => state === 'current').length;
	if (sync.level !== 'ready' || current === 0) {
		if (sync.headsets.some(({ state }) => state === 'outdated')) {
			return { isCurrent: false, text: 'Your headset has an older version' };
		}
		return { isCurrent: false, text: 'Not on your headset yet' };
	}
	if (total === 1) return { isCurrent: true, text: 'Up to date on your headset' };
	return { isCurrent: true, text: `Up to date on ${current} of ${total} headsets` };
}
