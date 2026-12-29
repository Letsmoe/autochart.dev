/** How both sides can answer a notice: counter-notice, court action, withdrawal and objection. */
import { surql } from 'surrealdb';
import { queryRows } from '#lib/server/db/client.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { kindNames } from '#lib/shared/catalogue.ts';
import { commit, logEntry, type TakedownContext } from './context';
import { claimantMail, formatDay, operatorMail, takedownLink, uploaderMail } from './notifications';
import { findAccount, noticeRecord } from './records';
import { subjectExists, subjectOf } from './subjects';
import { syncSuspension } from './suspension';
import { addBusinessDays, addDays } from './time';
import { endNotice, takeDown } from './transitions';
import type { CounterNotice, Notice } from './types';

export function canCounter(context: TakedownContext, notice: Notice): boolean {
	if (notice.status !== 'active' || !notice.filesDeleteAt) return false;
	return context.clock() < notice.filesDeleteAt;
}

/** The court deadline is later than the restore date, so a report can arrive after the level has returned. */
export function canReportCourtAction(context: TakedownContext, notice: Notice): boolean {
	if (!notice.courtDeadline || context.clock() >= notice.courtDeadline) return false;
	if (notice.status === 'countered') return true;
	return notice.status === 'restored' && notice.endedBy === 'deadline';
}

export function canWithdraw(notice: Notice): boolean {
	return !['restored', 'withdrawn', 'rejected', 'expired'].includes(notice.status);
}

export function canComplain(context: TakedownContext, notice: Notice): boolean {
	const decidedAt = notice.takenDownAt || notice.confirmedAt;
	if (!decidedAt) return false;
	return context.clock() < addDays(decidedAt, context.rules.counterWindowDays);
}

async function assertCanReturn(context: TakedownContext, notice: Notice) {
	const account = await findAccount(context.surreal, notice.uploaderId);
	if (account && (await subjectExists(context.surreal, notice))) return;
	const kind = kindNames[subjectOf(notice).kind];
	throw new RequestError(
		409,
		`The ${kind} or its account was deleted, there is nothing to restore.`
	);
}

function counterText(counter: CounterNotice, context: TakedownContext): string[] {
	return [
		`Name: ${counter.name}\nAddress: ${counter.address}\nTelephone: ${counter.phone}`,
		context.texts.mistakeStatement,
		context.texts.jurisdictionStatement,
		`Explanation: ${counter.explanation || '—'}`,
		`Signature: ${counter.signature}`
	];
}

export async function sendCounterNotice(
	context: TakedownContext,
	notice: Notice,
	counter: CounterNotice
): Promise<void> {
	if (!canCounter(context, notice)) {
		throw new RequestError(409, 'A counter-notice is no longer possible for this notice.');
	}
	await assertCanReturn(context, notice);
	const now = context.clock();
	const { restoreBusinessDays, courtBusinessDays, holidays } = context.rules;
	const restoreAt = addBusinessDays(now, restoreBusinessDays, holidays);
	const courtDeadline = addBusinessDays(now, courtBusinessDays, holidays);
	const values = { restoreDate: formatDay(restoreAt), courtDeadline: formatDay(courtDeadline) };
	const url = takedownLink(context, notice, 'claimant');
	await commit(context, [
		surql`UPDATE ${noticeRecord(notice.id)} SET status = 'countered', counter = ${counter},
			counteredAt = ${now}, restoreAt = ${restoreAt}, courtDeadline = ${courtDeadline},
			filesDeleteAt = NONE`,
		...claimantMail(
			context,
			notice,
			'counter',
			{
				subject: 'counterClaimantSubject',
				paragraphs: ['counterClaimantBody'],
				extra: counterText(counter, context),
				link: { label: 'Report a court action', url }
			},
			values
		),
		...(await uploaderMail(
			context,
			notice,
			'counter',
			{ subject: 'counterUploaderSubject', paragraphs: ['counterUploaderBody'] },
			values
		)),
		logEntry(context, notice.id, 'counter-notice', 'uploader')
	]);
	await syncSuspension(context, notice.uploaderId);
}

export async function reportCourtAction(
	context: TakedownContext,
	notice: Notice,
	description: string
): Promise<void> {
	if (!canReportCourtAction(context, notice)) {
		throw new RequestError(409, 'The time for reporting a court action is over.');
	}
	if (notice.status === 'restored') {
		await takeDown(context, notice, 'claimant');
	}
	// Taken from the notice as it was, since `takeDown` has cleared them
	const { counter, counteredAt, courtDeadline } = notice;
	const parts = { subject: 'courtSubject' as const, paragraphs: ['courtBody' as const] };
	await commit(context, [
		surql`UPDATE ${noticeRecord(notice.id)} SET status = 'upheld', restoreAt = NONE,
			filesDeleteAt = NONE, counter = ${counter}, counteredAt = ${counteredAt},
			courtDeadline = ${courtDeadline}`,
		...claimantMail(context, notice, 'court', parts),
		...(await uploaderMail(context, notice, 'court', parts)),
		...operatorMail(context, notice, 'a court action was reported'),
		logEntry(context, notice.id, 'court action reported', 'claimant', description)
	]);
	await syncSuspension(context, notice.uploaderId);
}

export async function withdrawNotice(context: TakedownContext, notice: Notice): Promise<void> {
	if (!canWithdraw(notice)) {
		throw new RequestError(409, 'This notice no longer stands.');
	}
	await endNotice(context, notice, {
		status: 'withdrawn',
		endedBy: 'claimant',
		cause: 'causeWithdrawn',
		actor: 'claimant'
	});
}

const openComplaintLimit = 3;

/** An objection that a person answers (DSA art. 20). */
export async function complain(
	context: TakedownContext,
	notice: Notice,
	party: 'claimant' | 'uploader',
	text: string
): Promise<void> {
	if (!canComplain(context, notice)) {
		throw new RequestError(409, 'The time for objections is over.');
	}
	const open = await queryRows(
		context.surreal,
		surql`SELECT id FROM takedownComplaint
			WHERE noticeId = ${notice.id} AND party = ${party} AND answeredAt = NONE`
	);
	if (open.length >= openComplaintLimit) {
		throw new RequestError(429, 'Your earlier objections are still waiting for an answer.');
	}
	const complaint = { noticeId: notice.id, party, text, createdAt: context.clock() };
	await commit(context, [
		surql`CREATE takedownComplaint CONTENT ${complaint}`,
		...operatorMail(context, notice, `an objection by the ${party}`),
		logEntry(context, notice.id, 'objection', party)
	]);
}
