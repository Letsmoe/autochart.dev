/** The takedown queue as the admins' page receives it. */
import type { PublishedKind } from '#lib/shared/catalogue.ts';
import type { NoticeStatusKey } from './takedownNames.ts';

export interface QueuedNotice {
	id: string;
	status: NoticeStatusKey;
	/** What it is about, and what `levelId` and `levelTitle` name. */
	kind: PublishedKind;
	levelId: string;
	uploaderId: string;
	levelTitle: string;
	claimantName: string;
	claimantEmail: string;
	work: string;
	reason: string;
	createdAt: string;
	sameSong: { id: string; title: string }[];
}

export interface TakedownQueueData {
	notices: QueuedNotice[];
	complaints: {
		id: string;
		noticeId: string;
		uploaderId?: string;
		party: string;
		text: string;
	}[];
}
