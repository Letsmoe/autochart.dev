import type { Decision } from '#lib/server/moderation/moderation.ts';
import { createLock } from '#lib/server/storage/lock.ts';
import { RequestError } from '#lib/server/requestError.ts';
import * as answers from './answers';
import type { TakedownContext } from './context';
import { runDeadlines } from './deadlines';
import { giveStrike, revokeStrike } from './moderatorStrikes';
import * as operator from './operator';
import type { createOutbox } from './outbox';
import { listStrikes } from './strikes';
import { confirmNotice, submitNotice, type Submission } from './submission';
import { liftSuspension, suspendAccount } from './suspension';
import { readToken, type TokenRole } from './tokens';
import type { CounterNotice, Notice } from './types';

type Deliver = ReturnType<typeof createOutbox>;

/** The takedown process. Changes run one after another, so no two of them see the same state. */
export class TakedownService {
	private readonly withLock = createLock();

	constructor(
		private readonly context: TakedownContext,
		private readonly deliver: Deliver
	) {}

	/** The notice and role behind a mailed link. */
	async open(token: string): Promise<{ notice: Notice; role: TokenRole }> {
		const parsed = readToken(this.context.secret, token);
		if (!parsed) throw new RequestError(404, 'This link is not valid.');
		const notice = await operator.requireNotice(this.context, parsed.noticeId);
		return { notice, role: parsed.role };
	}

	/** What the holder of a link may do now. */
	options(notice: Notice, role: TokenRole) {
		const claimant = role === 'claimant';
		const uploader = role === 'uploader';
		const complaintsOpen = answers.canComplain(this.context, notice);
		return {
			confirm: role === 'confirm' && notice.status === 'unconfirmed',
			withdraw: claimant && answers.canWithdraw(notice),
			reportCourtAction: claimant && answers.canReportCourtAction(this.context, notice),
			counter: uploader && answers.canCounter(this.context, notice),
			complain: (claimant || uploader) && complaintsOpen
		};
	}

	submit(submission: Submission) {
		return this.change(() => submitNotice(this.context, submission));
	}

	confirm(token: string) {
		return this.answer(token, 'confirm', (notice) => confirmNotice(this.context, notice.id));
	}

	counter(token: string, counter: CounterNotice) {
		return this.answer(token, 'uploader', (notice) =>
			answers.sendCounterNotice(this.context, notice, counter)
		);
	}

	reportCourtAction(token: string, description: string) {
		return this.answer(token, 'claimant', (notice) =>
			answers.reportCourtAction(this.context, notice, description)
		);
	}

	withdraw(token: string) {
		return this.answer(token, 'claimant', (notice) => answers.withdrawNotice(this.context, notice));
	}

	async complain(token: string, text: string) {
		const { role } = await this.open(token);
		if (role === 'confirm') throw new RequestError(403, 'This link does not allow that.');
		return this.answer(token, role, (notice) => answers.complain(this.context, notice, role, text));
	}

	/** The account whose upload a notice is about. */
	async uploaderOf(noticeId: string): Promise<string> {
		const notice = await operator.requireNotice(this.context, noticeId);
		return notice.uploaderId;
	}

	async uploaderOfComplaint(complaintId: string): Promise<string> {
		return this.uploaderOf(await operator.noticeOfComplaint(this.context, complaintId));
	}

	operatorTakeDown(noticeId: string, adminName: string) {
		return this.change(() => operator.operatorTakeDown(this.context, noticeId, adminName));
	}

	operatorReject(noticeId: string, adminName: string) {
		return this.change(() => operator.operatorReject(this.context, noticeId, adminName));
	}

	answerComplaint(complaintId: string, answer: string, adminName: string) {
		return this.change(() =>
			operator.answerComplaint(this.context, complaintId, answer, adminName)
		);
	}

	/** Strikes and suspensions follow from notices too, so moderators change them here. */
	giveStrike(decision: Decision) {
		return this.change(() => giveStrike(this.context, decision));
	}

	revokeStrike(decision: Decision) {
		return this.change(() => revokeStrike(this.context, decision));
	}

	/** Without `until`, for good. */
	suspend(decision: Decision, until?: Date) {
		return this.change(() => suspendAccount(this.context, decision, until));
	}

	liftSuspension(decision: Decision) {
		return this.change(() => liftSuspension(this.context, decision));
	}

	strikesOf(userId: string) {
		return listStrikes(this.context, userId);
	}

	async queue() {
		const notices = await operator.listNotices(this.context);
		const withOthers = await Promise.all(
			notices.map(async (notice) => ({
				...notice,
				sameSong: await operator.levelsWithSameSong(this.context, notice)
			}))
		);
		return {
			notices: withOthers,
			complaints: await operator.listOpenComplaints(this.context),
			log: await operator.listLog(this.context)
		};
	}

	/** The background job: deadlines, then whatever waits to be sent. */
	async runJob(): Promise<void> {
		await this.withLock(() => runDeadlines(this.context));
		await this.context.afterChange?.();
		await this.deliver(this.context.clock());
	}

	private async change<Result>(operation: () => Promise<Result>): Promise<Result> {
		const result = await this.withLock(operation);
		await this.context.afterChange?.();
		this.deliver(this.context.clock()).catch((error: unknown) =>
			console.error('Delivering takedown mails failed', error)
		);
		return result;
	}

	private answer(token: string, role: TokenRole, act: (notice: Notice) => Promise<void>) {
		return this.change(async () => {
			const opened = await this.open(token);
			if (opened.role !== role) {
				throw new RequestError(403, 'This link does not allow that.');
			}
			await act(opened.notice);
		});
	}
}
