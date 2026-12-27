/** What the operator does with notices and objections, and the lists the admin pages show. */
import { RecordId, surql } from 'surrealdb';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { levelsWithSongs, withSameRecordings } from '#lib/server/songs/songLibrary.ts';
import { commit, logEntry, type TakedownContext } from './context';
import { claimantMail, uploaderMail } from './notifications';
import { findNotice, findNotices } from './records';
import { endNotice, takeDown } from './transitions';
import { standingStatuses, type Notice } from './types';

export interface Complaint {
	id: string;
	noticeId: string;
	party: 'claimant' | 'uploader';
	text: string;
	answer?: string;
}

export interface LogLine {
	noticeId: string;
	action: string;
	actor: string;
	detail: string;
	createdAt: string;
}

export interface OtherLevel {
	id: string;
	title: string;
}

export async function requireNotice(context: TakedownContext, noticeId: string): Promise<Notice> {
	const notice = await findNotice(context.surreal, noticeId);
	if (!notice) throw new RequestError(404, 'There is no such notice.');
	return notice;
}

export async function noticeOfComplaint(
	context: TakedownContext,
	complaintId: string
): Promise<string> {
	const record = new RecordId('takedownComplaint', complaintId);
	const complaint = await queryFirst<Complaint>(context.surreal, surql`SELECT * FROM ${record}`);
	if (!complaint) throw new RequestError(409, 'There is no such objection waiting.');
	return complaint.noticeId;
}

/** Puts a notice into effect, whatever held or ended it before. */
export async function operatorTakeDown(
	context: TakedownContext,
	noticeId: string,
	adminName: string
): Promise<void> {
	const notice = await requireNotice(context, noticeId);
	if (standingStatuses.includes(notice.status)) {
		throw new RequestError(409, 'This notice already stands.');
	}
	await takeDown(context, notice, adminName);
}

export async function operatorReject(
	context: TakedownContext,
	noticeId: string,
	adminName: string
): Promise<void> {
	const notice = await requireNotice(context, noticeId);
	if (notice.status === 'rejected') {
		throw new RequestError(409, 'This notice is already rejected.');
	}
	await endNotice(context, notice, {
		status: 'rejected',
		endedBy: 'operator',
		cause: 'causeRejected',
		actor: adminName
	});
}

export async function answerComplaint(
	context: TakedownContext,
	complaintId: string,
	answer: string,
	adminName: string
): Promise<void> {
	const record = new RecordId('takedownComplaint', complaintId);
	const complaint = await queryFirst<Complaint>(context.surreal, surql`SELECT * FROM ${record}`);
	if (!complaint || complaint.answer) {
		throw new RequestError(409, 'There is no such objection waiting.');
	}
	const notice = await requireNotice(context, complaint.noticeId);
	const parts = {
		subject: 'complaintSubject' as const,
		paragraphs: ['complaintBody' as const, 'redress' as const]
	};
	let mails = claimantMail(context, notice, 'complaint', parts, { answer });
	if (complaint.party === 'uploader') {
		mails = await uploaderMail(context, notice, 'complaint', parts, { answer });
	}
	await commit(context, [
		surql`UPDATE ${record} SET answer = ${answer}, answeredAt = ${context.clock()}`,
		...mails,
		logEntry(context, notice.id, 'objection answered', adminName, answer)
	]);
}

/** The newest 200. */
export async function listNotices(context: TakedownContext): Promise<Notice[]> {
	const notices = await findNotices(context.surreal, surql`true`);
	const newestFirst = notices.sort((first, second) => +second.createdAt - +first.createdAt);
	return newestFirst.slice(0, 200);
}

export async function listOpenComplaints(context: TakedownContext): Promise<Complaint[]> {
	return queryRows<Complaint>(
		context.surreal,
		surql`SELECT *, record::id(id) AS id FROM takedownComplaint
			WHERE answeredAt = NONE ORDER BY createdAt ASC`
	);
}

export async function listLog(context: TakedownContext): Promise<LogLine[]> {
	const rows = await queryRows<LogLine>(
		context.surreal,
		surql`SELECT * FROM takedownLog ORDER BY createdAt DESC LIMIT 300`
	);
	return rows.map(({ noticeId, action, actor, detail, createdAt }) => ({
		noticeId,
		action,
		actor,
		detail,
		createdAt: String(createdAt)
	}));
}

/** Other levels with the same recording, which the notice does not cover by itself. */
export async function levelsWithSameSong(
	context: TakedownContext,
	notice: Notice
): Promise<OtherLevel[]> {
	const songHashes = await withSameRecordings(context.surreal, notice.songHashes);
	const levels = await levelsWithSongs(context.surreal, songHashes);
	return levels.filter((level) => level.id !== notice.levelId);
}
