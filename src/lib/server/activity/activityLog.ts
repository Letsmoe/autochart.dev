/**
 * What accounts did. Recording only puts it into memory, and the database gets it in batches: a request neither
 * waits for it nor fails because of it.
 */
import { surql, type Surreal } from 'surrealdb';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { RateLimiter } from '#lib/server/security/rateLimiter.ts';
import type { ActivityAction, ActivitySubject } from '#lib/shared/activity.ts';

interface PendingActivity {
	userId: string;
	action: ActivityAction;
	subject?: ActivitySubject;
	at: Date;
}

const daysKept = 90;
const day = 86_400_000;
/** Beyond this the database has been away for long, and memory matters more. */
const mostPending = 5000;
const hour = 3_600_000;

export class ActivityLog {
	private pending: PendingActivity[] = [];
	private writing: Promise<void> = Promise.resolve();
	private readonly oncePerHour = new RateLimiter(1, hour);

	constructor(
		private readonly surreal: Surreal,
		private readonly now: () => Date
	) {}

	record(userId: string, action: ActivityAction, subject?: ActivitySubject): void {
		if (this.pending.length >= mostPending) return;
		this.pending.push({ userId, action, subject, at: this.now() });
	}

	/** For what headsets do by themselves again and again. */
	recordHourly(userId: string, action: ActivityAction): void {
		if (this.oncePerHour.allow(`${userId} ${action}`)) this.record(userId, action);
	}

	/** Writes what has come together. Batches never overlap. */
	flush(): Promise<void> {
		const next = this.writing.then(() => this.writePending());
		this.writing = next.catch(() => undefined);
		return next;
	}

	async hasObjected(userId: string): Promise<boolean> {
		const objection = await queryFirst(
			this.surreal,
			surql`SELECT id FROM activityObjection WHERE user = ${userRecord(userId)}`
		);
		return objection !== undefined;
	}

	/** Ends the log of an account and deletes what it holds, or starts it again. */
	async setObjection(userId: string, objects: boolean): Promise<void> {
		const user = userRecord(userId);
		await this.surreal.query(surql`DELETE activityObjection WHERE user = ${user}`);
		if (!objects) return;
		await this.surreal.query(surql`CREATE activityObjection CONTENT ${{ user }}`);
		await this.removeActivities(userId);
	}

	async removeAllOf(userId: string): Promise<void> {
		await this.removeActivities(userId);
		await this.surreal.query(surql`DELETE activityObjection WHERE user = ${userRecord(userId)}`);
	}

	async removeOld(): Promise<void> {
		const oldest = new Date(this.now().getTime() - daysKept * day);
		await this.surreal.query(surql`DELETE activity WHERE at < ${oldest}`);
	}

	private async removeActivities(userId: string): Promise<void> {
		this.pending = this.pending.filter((activity) => activity.userId !== userId);
		await this.writing;
		await this.surreal.query(surql`DELETE activity WHERE user = ${userRecord(userId)}`);
	}

	private async writePending(): Promise<void> {
		const batch = this.pending;
		if (batch.length === 0) return;
		this.pending = [];
		const users = [...new Set(batch.map(({ userId }) => userId))].map(userRecord);
		const logged = await queryRows<string>(
			this.surreal,
			surql`SELECT VALUE record::id(id) FROM ${users}
				WHERE id NOT IN (SELECT VALUE user FROM activityObjection)`
		);
		const rows = batch
			.filter(({ userId }) => logged.includes(userId))
			.map(({ userId, action, subject, at }) => ({
				user: userRecord(userId),
				action,
				at,
				subjectKind: subject?.kind,
				subjectId: subject?.id
			}));
		if (rows.length > 0) await this.surreal.query(surql`INSERT INTO activity ${rows}`);
	}
}
