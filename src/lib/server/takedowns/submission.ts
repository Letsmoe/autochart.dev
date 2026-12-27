/** A notice from its receipt to the takedown: stored, confirmed by mail, or held back for the operator. */
import { RecordId, surql } from 'surrealdb';
import { RequestError } from '#lib/server/requestError.ts';
import { commit, logEntry, type TakedownContext } from './context';
import { claimantMail, operatorMail, takedownLink } from './notifications';
import { findNotice, findNotices, noticeRecord } from './records';
import { reportedSubject, subjectOf } from './subjects';
import { takeDown } from './transitions';
import { addDays, addHours } from './time';
import type { Claim, Claimant, Notice, NoticeStatus, SubjectKind } from './types';

export interface Submission {
	/** What the notice is about; a level if it is missing. */
	subjectKind?: SubjectKind;
	levelId: string;
	claimant: Claimant;
	claim: Claim;
}

function newNoticeId(): string {
	return crypto.randomUUID().replaceAll('-', '');
}

/** Stores a notice. It does nothing until its sender confirms the mail address. */
export async function submitNotice(
	context: TakedownContext,
	submission: Submission
): Promise<string> {
	const subject = await reportedSubject(context.surreal, subjectOf(submission));
	const notice: Notice = {
		...subject,
		id: newNoticeId(),
		status: 'unconfirmed',
		claimant: submission.claimant,
		claim: submission.claim,
		createdAt: context.clock()
	};
	const record = { ...notice, id: new RecordId('takedownNotice', notice.id) };
	await commit(context, [
		surql`CREATE takedownNotice CONTENT ${record}`,
		...confirmationMail(context, notice),
		logEntry(context, notice.id, 'notice received', 'claimant')
	]);
	return notice.id;
}

function confirmationMail(context: TakedownContext, notice: Notice) {
	const url = takedownLink(context, notice, 'confirm');
	return claimantMail(
		context,
		notice,
		'confirm',
		{
			subject: 'confirmSubject',
			paragraphs: ['confirmBody'],
			link: { label: 'Confirm the notice', url }
		},
		{ hours: context.rules.confirmHours }
	);
}

/** Whether the sender has reported unusually much or was wrong before. */
async function needsOperator(context: TakedownContext, notice: Notice): Promise<boolean> {
	const { email, clientAddress } = notice.claimant;
	const wrongStatuses: NoticeStatus[] = ['rejected', 'withdrawn', 'restored'];
	const wrongBefore = await findNotices(
		context.surreal,
		surql`claimant.email = ${email} AND status IN ${wrongStatuses} AND confirmedAt != NONE`
	);
	if (wrongBefore.length > 0) return true;
	const since = addDays(context.clock(), -context.rules.holdDays);
	const recent = await findNotices(
		context.surreal,
		surql`(claimant.email = ${email} OR claimant.clientAddress = ${clientAddress})
			AND confirmedAt > ${since}`
	);
	const levelIds = new Set([notice.levelId, ...recent.map((other) => other.levelId)]);
	return levelIds.size > context.rules.holdLevels;
}

async function hold(context: TakedownContext, notice: Notice): Promise<void> {
	await commit(context, [
		surql`UPDATE ${noticeRecord(notice.id)} SET status = 'held'`,
		...claimantMail(context, notice, 'held', {
			subject: 'heldSubject',
			paragraphs: ['heldBody'],
			link: { label: 'Your notice', url: takedownLink(context, notice, 'claimant') }
		}),
		...operatorMail(context, notice, 'a notice is held back for checking'),
		logEntry(context, notice.id, 'held for the operator', 'system')
	]);
}

/** Nothing happens to the level, but a complete notice may count without the confirmation. */
async function expire(context: TakedownContext, notice: Notice): Promise<void> {
	await commit(context, [
		surql`UPDATE ${noticeRecord(notice.id)} SET status = 'expired'`,
		...operatorMail(context, notice, 'its sender did not confirm it in time, please check it'),
		logEntry(context, notice.id, 'expired unconfirmed', 'system')
	]);
}

export async function expireUnconfirmed(context: TakedownContext): Promise<void> {
	const oldest = addHours(context.clock(), -context.rules.confirmHours);
	const notices = await findNotices(
		context.surreal,
		surql`status = 'unconfirmed' AND createdAt <= ${oldest}`
	);
	for (const notice of notices) {
		await expire(context, notice);
	}
}

/** Takes the level down at once, unless the notice is held for the operator. */
export async function confirmNotice(context: TakedownContext, noticeId: string): Promise<void> {
	await expireUnconfirmed(context);
	const notice = await findNotice(context.surreal, noticeId);
	if (notice?.status !== 'unconfirmed') {
		throw new RequestError(409, 'This notice was already confirmed or has expired.');
	}
	const now = context.clock();
	await commit(context, [
		surql`UPDATE ${noticeRecord(notice.id)} SET confirmedAt = ${now}`,
		logEntry(context, notice.id, 'confirmed', 'claimant')
	]);
	if (await needsOperator(context, notice)) return hold(context, notice);
	await takeDown(context, notice, 'system');
}
