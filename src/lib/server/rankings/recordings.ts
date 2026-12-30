/** Which recordings stay. Every one holds a ticket of its own, so no two plays share a file. */
import { BoundQuery, surql, type RecordId, type Surreal } from 'surrealdb';
import { queryRows } from '#lib/server/db/client.ts';
import type { BlobStorage } from '#lib/server/storage/blobStorage.ts';
import { recordingRules } from '#lib/shared/rankings/rankingRules.ts';

interface RecordedPlay {
	id: RecordId;
	recording?: string;
}

const day = 86_400_000;
const playsPerRun = 1000;
/** A link keeps the recording to race, unless a moderator removed the play. */
const hasNoLink = `(verification = 'rejected'
	OR count(SELECT id FROM scoreLink WHERE play = $parent.id LIMIT 1) = 0)`;

export class Recordings {
	constructor(
		private readonly surreal: Surreal,
		private readonly storage: BlobStorage
	) {}

	async remove({ id, recording }: RecordedPlay): Promise<void> {
		if (recording === undefined) return;
		await this.storage.remove(recording);
		await this.surreal.query(surql`UPDATE ${id} SET recording = NONE, recordingBytes = 0`);
	}

	/** Deletes what nobody will ask for any more; the scores stay. Confirmed plays teach what genuine ones look like. */
	async removeOld(now: Date): Promise<void> {
		const surplusEnd = new Date(now.getTime() - recordingRules.surplusDaysKept * day);
		const removedEnd = new Date(now.getTime() - recordingRules.removedDaysKept * day);
		const plays = [
			...(await this.beaten()),
			...(await this.surplusOf(surplusEnd)),
			...(await this.removedBefore(removedEnd))
		];
		for (const play of plays) await this.remove(play);
	}

	/** Plays whose player did better on the same chart. */
	private async beaten(): Promise<RecordedPlay[]> {
		return queryRows<RecordedPlay>(
			this.surreal,
			surql`SELECT id, recording FROM play WHERE recording != NONE
				AND verification = NONE
				AND isBest != true AND isCounting != true
				AND count(SELECT id FROM play WHERE chart = $parent.chart AND user = $parent.user
					AND isBest = true LIMIT 1) > 0 AND `
				.append(new BoundQuery(hasNoLink))
				.append(surql` LIMIT ${playsPerRun}`)
		);
	}

	private async removedBefore(oldest: Date): Promise<RecordedPlay[]> {
		return queryRows<RecordedPlay>(
			this.surreal,
			surql`SELECT id, recording FROM play WHERE recording != NONE AND receivedAt < ${oldest}
				AND verification NOT IN ['waiting', 'postponed', 'confirmed']
				AND isBest != true AND isCounting != true
				AND count(SELECT id FROM verificationEntry WHERE subject = $parent.id
					AND decidedAt > ${oldest} LIMIT 1) = 0 AND `
				.append(new BoundQuery(hasNoLink))
				.append(surql` LIMIT ${playsPerRun}`)
		);
	}

	/** Best plays that are neither among their player's first ones nor among those of the chart. */
	private async surplusOf(oldest: Date): Promise<RecordedPlay[]> {
		return queryRows<RecordedPlay>(
			this.surreal,
			surql`SELECT id, recording FROM play WHERE recording != NONE AND receivedAt < ${oldest}
				AND verification NOT IN ['waiting', 'postponed', 'confirmed']
				AND (isBest = true OR isCounting = true)
				AND count(SELECT id FROM play WHERE chart = $parent.chart AND isBest = true
					AND score > $parent.score LIMIT ${recordingRules.placesKept})
					>= ${recordingRules.placesKept}
				AND count(SELECT id FROM play WHERE user = $parent.user AND isBest = true
					AND groove >= $parent.groove AND id != $parent.id
					LIMIT ${recordingRules.bestPlaysKept}) >= ${recordingRules.bestPlaysKept} AND `
				.append(new BoundQuery(hasNoLink))
				.append(surql` LIMIT ${playsPerRun}`)
		);
	}
}
