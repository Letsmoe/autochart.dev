/** What the takedown process does by itself once time has passed. */
import { surql } from 'surrealdb';
import { queryRows } from '#lib/server/db/client.ts';
import { commit, logEntry, type TakedownContext } from './context';
import { uploaderMail } from './notifications';
import { findNotices, noticeRecord } from './records';
import { removeOldNotices } from './retention';
import { subjectOf } from './subjects';
import { expireUnconfirmed } from './submission';
import { liftExpiredSuspensions, syncSuspension } from './suspension';
import { endNotice } from './transitions';
import { strikingStatuses, type Notice } from './types';

async function restoreCountered(context: TakedownContext): Promise<void> {
	const due = await findNotices(
		context.surreal,
		surql`status = 'countered' AND restoreAt <= ${context.clock()}`
	);
	for (const notice of due) {
		await endNotice(context, notice, {
			status: 'restored',
			endedBy: 'deadline',
			cause: 'causeCounter',
			actor: 'system'
		});
	}
}

/** Whether another notice against the level may still end with the level returning or with a court case. */
async function needsFiles(context: TakedownContext, notice: Notice): Promise<boolean> {
	const others = await findNotices(
		context.surreal,
		surql`levelId = ${notice.levelId} AND id != ${noticeRecord(notice.id)}
			AND (status = 'countered' OR (status = 'upheld' AND counteredAt != NONE)
				OR filesDeleteAt > ${context.clock()})`
	);
	return others.length > 0;
}

/** The files go first: if the server stops in between, the next run finishes the step. */
async function makeFinal(context: TakedownContext, notice: Notice): Promise<void> {
	if (!(await needsFiles(context, notice))) {
		await context.purgeFiles(subjectOf(notice));
	}
	await commit(context, [
		surql`UPDATE ${noticeRecord(notice.id)} SET status = 'upheld', filesDeleteAt = NONE`,
		...(await uploaderMail(context, notice, 'final', {
			subject: 'finalSubject',
			paragraphs: ['finalBody']
		})),
		logEntry(context, notice.id, 'final, files deleted', 'system')
	]);
}

/** NONE sorts before every date, so it has to be ruled out. */
async function finishUnanswered(context: TakedownContext): Promise<void> {
	const due = await findNotices(
		context.surreal,
		surql`status IN ${strikingStatuses} AND filesDeleteAt != NONE
			AND filesDeleteAt <= ${context.clock()}`
	);
	for (const notice of due) {
		await makeFinal(context, notice);
	}
}

/** Strikes age out, and a stopped server may have missed a suspension. */
async function syncSuspensions(context: TakedownContext): Promise<void> {
	const uploaders = await queryRows<string>(
		context.surreal,
		surql`SELECT VALUE uploaderId FROM takedownNotice WHERE status IN ${strikingStatuses}`
	);
	const struck = await queryRows<string>(
		context.surreal,
		surql`SELECT VALUE userId FROM strike WHERE revokedAt = NONE`
	);
	const suspended = await queryRows<string>(
		context.surreal,
		surql`SELECT VALUE record::id(id) FROM user WHERE suspendedBy = 'strikes'`
	);
	for (const userId of new Set([...uploaders, ...struck, ...suspended])) {
		await syncSuspension(context, userId);
	}
}

/** Everything that is due. Running it again changes nothing. */
export async function runDeadlines(context: TakedownContext): Promise<void> {
	await expireUnconfirmed(context);
	await restoreCountered(context);
	await finishUnanswered(context);
	await liftExpiredSuspensions(context);
	await syncSuspensions(context);
	await removeOldNotices(context);
}
