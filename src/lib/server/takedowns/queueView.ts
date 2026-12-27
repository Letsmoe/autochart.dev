import type { TakedownService } from './service';
import { subjectOf } from './subjects';

/** The queue without network addresses, for the operator's page. */
export async function takedownQueueView(takedowns: TakedownService) {
	const { notices, complaints } = await takedowns.queue();
	const uploaders = new Map(notices.map((notice) => [notice.id, notice.uploaderId]));
	return {
		notices: notices.map((notice) => ({
			id: notice.id,
			status: notice.status,
			kind: subjectOf(notice).kind,
			levelId: notice.levelId,
			uploaderId: notice.uploaderId,
			levelTitle: notice.levelTitle,
			claimantName: notice.claimant.organisation || notice.claimant.name,
			claimantEmail: notice.claimant.email,
			work: notice.claim.work,
			reason: notice.claim.reason,
			createdAt: notice.createdAt.toISOString(),
			sameSong: notice.sameSong.map(({ id, title }) => ({ id, title }))
		})),
		complaints: complaints.map(({ id, noticeId, party, text }) => ({
			id,
			noticeId,
			uploaderId: uploaders.get(noticeId),
			party,
			text
		}))
	};
}
