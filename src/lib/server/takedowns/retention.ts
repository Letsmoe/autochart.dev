/** Deletes the personal data in old notices, see "How long records are kept" in docs/takedowns.md. */
import { surql, type BoundQuery } from 'surrealdb';
import { queryFirst } from '#lib/server/db/client.ts';
import { commit, type TakedownContext } from './context';
import { findNotices, noticeRecord } from './records';
import { addDays, addYears } from './time';
import type { Claim, Claimant, Notice, NoticeStatus } from './types';

/** Upheld notices end as well, but the block of their songs rests on them. */
const endedStatuses: NoticeStatus[] = ['restored', 'withdrawn', 'rejected'];

const noClaimant: Claimant = {
	name: '',
	organisation: '',
	address: '',
	country: '',
	email: '',
	phone: '',
	clientAddress: ''
};

function claimWithoutText(claim: Claim): Claim {
	return { actingFor: claim.actingFor, work: '', workReference: '', reason: '', signature: '' };
}

/** What was said and done about a notice. */
function historyDeletion(notice: Notice): BoundQuery[] {
	return [
		surql`DELETE takedownComplaint WHERE noticeId = ${notice.id}`,
		surql`DELETE takedownLog WHERE noticeId = ${notice.id}`
	];
}

async function deleteNotice(context: TakedownContext, notice: Notice): Promise<void> {
	await commit(context, [surql`DELETE ${noticeRecord(notice.id)}`, ...historyDeletion(notice)]);
}

async function anonymizeNotice(context: TakedownContext, notice: Notice): Promise<void> {
	await commit(context, [
		surql`UPDATE ${noticeRecord(notice.id)} SET claimant = ${noClaimant},
			claim = ${claimWithoutText(notice.claim)}, counter = NONE`,
		...historyDeletion(notice)
	]);
}

async function hadStepSince(
	context: TakedownContext,
	notice: Notice,
	oldest: Date
): Promise<boolean> {
	const step = await queryFirst(
		context.surreal,
		surql`SELECT id FROM takedownLog
			WHERE noticeId = ${notice.id} AND createdAt > ${oldest} LIMIT 1`
	);
	return step !== undefined;
}

async function removeUnconfirmed(context: TakedownContext): Promise<void> {
	const oldest = addDays(context.clock(), -context.rules.unconfirmedDays);
	const notices = await findNotices(
		context.surreal,
		surql`status = 'expired' AND createdAt <= ${oldest}`
	);
	for (const notice of notices) {
		await deleteNotice(context, notice);
	}
}

/** A reported court action keeps its notice: only the operator learns how the case ends. */
async function removeEnded(context: TakedownContext): Promise<void> {
	const oldest = addYears(context.clock(), -context.rules.recordYears);
	const notices = await findNotices(
		context.surreal,
		surql`createdAt <= ${oldest} AND claimant.email != '' AND (status IN ${endedStatuses}
			OR (status = 'upheld' AND counteredAt = NONE))`
	);
	for (const notice of notices) {
		if (await hadStepSince(context, notice, oldest)) continue;
		if (notice.status === 'upheld') await anonymizeNotice(context, notice);
		if (notice.status !== 'upheld') await deleteNotice(context, notice);
	}
	// Refused uploads are logged without a notice of their own
	await context.surreal.query(
		surql`DELETE takedownLog WHERE noticeId = '' AND createdAt <= ${oldest}`
	);
}

export async function removeOldNotices(context: TakedownContext): Promise<void> {
	await removeUnconfirmed(context);
	await removeEnded(context);
}
