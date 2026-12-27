/** Puts charts and plays into the queue that `/admin/verification` shows. Nothing is listed twice. */
import { RecordId, surql, type Surreal } from 'surrealdb';
import { queryFirst } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import {
	chartVerification,
	type VerificationKind,
	type VerificationReason,
	type VerificationState
} from '#lib/shared/rankings/rankingRules.ts';
import { type ChartRow, type PlayRow } from './rankingRecords';

export interface EntryRow {
	id: RecordId;
	kind: VerificationKind;
	subject: RecordId;
	reasons: VerificationReason[];
	state: VerificationState;
	decidedStars?: number;
	decidedBy?: string;
	decidedAt?: { toDate(): Date };
	note?: string;
	createdAt: { toDate(): Date };
}

export function entryRecord(subject: RecordId): RecordId {
	return new RecordId('verificationEntry', `${subject.table.name}_${idOf(subject)}`);
}

export class VerificationQueue {
	constructor(private readonly surreal: Surreal) {}

	/** A decided chart only comes back when its stars have moved. */
	async askForChart(chart: ChartRow, reasons: VerificationReason[]): Promise<void> {
		const entry = await this.find(chart.id);
		if (entry === undefined) {
			if (reasons.length > 0) await this.add('chart', chart.id, reasons);
			return;
		}
		const { decidedStars } = entry;
		if (decidedStars === undefined) return;
		if (Math.abs(decidedStars - chart.stars) <= chartVerification.starsMoved) return;
		await this.reopen(chart.id, ['starsMoved']);
	}

	/** The play stops counting until it is decided. */
	async askForPlay(play: PlayRow, reasons: VerificationReason[]): Promise<void> {
		const entry = await this.find(play.id);
		if (entry === undefined) {
			await this.add('play', play.id, reasons);
			return;
		}
		if (entry.state !== 'waiting' && entry.state !== 'postponed') return;
		await this.addReasons(entry, reasons);
		await this.hold(play.id, entry.state);
	}

	/** Goes on counting, or a report would be a way to hurt a rival. */
	async addReported(play: PlayRow): Promise<void> {
		const entry = await this.find(play.id);
		if (entry !== undefined) {
			await this.addReasons(entry, ['reported']);
			return;
		}
		await this.create('play', play.id, ['reported']);
	}

	async find(subject: RecordId): Promise<EntryRow | undefined> {
		return queryFirst<EntryRow>(this.surreal, surql`SELECT * FROM ${entryRecord(subject)}`);
	}

	async create(
		kind: VerificationKind,
		subject: RecordId,
		reasons: VerificationReason[]
	): Promise<void> {
		await this.surreal.query(
			surql`CREATE ${entryRecord(subject)} CONTENT ${{ kind, subject, reasons }}`
		);
	}

	private async add(kind: VerificationKind, subject: RecordId, reasons: VerificationReason[]) {
		await this.create(kind, subject, reasons);
		await this.hold(subject, 'waiting');
	}

	private async hold(subject: RecordId, state: VerificationState): Promise<void> {
		await this.surreal.query(surql`UPDATE ${subject} SET verification = ${state}`);
	}

	private async addReasons(entry: EntryRow, reasons: VerificationReason[]): Promise<void> {
		const all = [...new Set([...entry.reasons, ...reasons])];
		await this.surreal.query(surql`UPDATE ${entry.id} SET reasons = ${all}`);
	}

	private async reopen(subject: RecordId, reasons: VerificationReason[]): Promise<void> {
		await this.surreal.query(
			surql`UPDATE ${entryRecord(subject)} SET state = 'waiting', reasons = ${reasons},
				decidedStars = NONE, decidedBy = NONE, decidedAt = NONE, note = NONE`
		);
		await this.hold(subject, 'waiting');
	}
}
