/** State changes several steps share: taking a level down and ending a notice. */
import { surql, type BoundQuery } from 'surrealdb';
import { queryRows } from '#lib/server/db/client.ts';
import { commit, logEntry, type TakedownContext } from './context';
import { claimantMail, formatDay, takedownLink, uploaderMail } from './notifications';
import { hasOtherStandingNotice, noticeRecord } from './records';
import { listStrikes } from './strikes';
import { subjectOf, subjectRecord } from './subjects';
import { syncSuspension } from './suspension';
import { fill, type TakedownTexts } from './texts';
import { addDays } from './time';
import { standingStatuses, type EndedBy, type Notice } from './types';

/**
 * Makes the notice active and the level unavailable, and starts the time for a counter-notice. It clears any
 * earlier counter-notice and its deadlines from the stored notice.
 */
export async function takeDown(
	context: TakedownContext,
	notice: Notice,
	actor: string
): Promise<void> {
	const now = context.clock();
	const filesDeleteAt = addDays(now, context.rules.counterWindowDays);
	await commit(context, [
		surql`UPDATE ${noticeRecord(notice.id)} SET status = 'active', takenDownAt = ${now},
			filesDeleteAt = ${filesDeleteAt}, restoreAt = NONE, courtDeadline = NONE,
			counter = NONE, counteredAt = NONE, endedBy = NONE`,
		surql`UPDATE ${subjectRecord(notice)} SET takenDown = true`,
		...takenDownClaimantMail(context, notice),
		...(await takenDownUploaderMail(context, notice, filesDeleteAt)),
		logEntry(context, notice.id, 'taken down', actor)
	]);
	await syncSuspension(context, notice.uploaderId);
}

function automatedMeansFor(notice: Notice): keyof TakedownTexts {
	const { kind } = subjectOf(notice);
	if (kind === 'level' || kind === 'openLevel') return 'automatedMeans';
	return 'automatedMeansSaber';
}

function takenDownClaimantMail(context: TakedownContext, notice: Notice): BoundQuery[] {
	const url = takedownLink(context, notice, 'claimant');
	return claimantMail(context, notice, 'taken-down', {
		subject: 'takenDownClaimantSubject',
		paragraphs: ['takenDownClaimantBody', automatedMeansFor(notice)],
		link: { label: 'Your notice', url }
	});
}

/** Several notices against one level are one strike. */
async function strikesAfter(context: TakedownContext, notice: Notice): Promise<number> {
	const strikes = await listStrikes(context, notice.uploaderId);
	const others = strikes.filter(({ counts, levelId }) => counts && levelId !== notice.levelId);
	return others.length + 1;
}

/** The statement of reasons (DSA art. 17). */
async function takenDownUploaderMail(
	context: TakedownContext,
	notice: Notice,
	filesDeleteAt: Date
): Promise<BoundQuery[]> {
	const url = takedownLink(context, notice, 'uploader');
	return uploaderMail(
		context,
		notice,
		'taken-down',
		{
			subject: 'takenDownUploaderSubject',
			paragraphs: [
				'takenDownUploaderBody',
				'noticeStrike',
				'strikeRule',
				'legalGround',
				automatedMeansFor(notice),
				'redress'
			],
			link: { label: 'Answer the notice', url }
		},
		{
			number: await strikesAfter(context, notice),
			limit: context.rules.strikeLimit,
			days: context.rules.strikeDays,
			claimantName: notice.claimant.organisation || notice.claimant.name,
			work: notice.claim.work,
			reason: notice.claim.reason,
			deadline: formatDay(filesDeleteAt)
		}
	);
}

export interface Ending {
	status: 'restored' | 'withdrawn' | 'rejected';
	endedBy: EndedBy;
	cause: keyof TakedownTexts;
	actor: string;
}

/** Takes a notice away. The level returns unless another notice stands against it. */
export async function endNotice(
	context: TakedownContext,
	notice: Notice,
	ending: Ending
): Promise<void> {
	const { status, endedBy, actor } = ending;
	const statements = [
		surql`UPDATE ${noticeRecord(notice.id)} SET status = ${status}, endedBy = ${endedBy},
			filesDeleteAt = NONE, restoreAt = NONE`,
		logEntry(context, notice.id, status, actor)
	];
	if (standingStatuses.includes(notice.status)) {
		statements.push(...(await restoreStatements(context, notice, ending)));
	}
	await commit(context, statements);
	await syncSuspension(context, notice.uploaderId);
}

async function restoreStatements(
	context: TakedownContext,
	notice: Notice,
	ending: Ending
): Promise<BoundQuery[]> {
	if (await hasOtherStandingNotice(context.surreal, notice)) return [];
	const extra = [];
	const purged = await queryRows<boolean>(
		context.surreal,
		surql`SELECT VALUE filesPurged FROM ${subjectRecord(notice)}`
	);
	if (purged[0]) extra.push(context.texts.filesGone);
	const parts = {
		subject: 'restoredSubject' as const,
		paragraphs: ['restoredBody' as const],
		extra
	};
	const values = { cause: fill(context.texts[ending.cause]) };
	return [
		surql`UPDATE ${subjectRecord(notice)} SET takenDown = false`,
		...claimantMail(context, notice, 'restored', parts, values),
		...(await uploaderMail(context, notice, 'restored', parts, values))
	];
}
