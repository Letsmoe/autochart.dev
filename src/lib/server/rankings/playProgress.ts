/** A player's own progress, read from their plays. */
import { surql, type Surreal } from 'surrealdb';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import type { ProgressRange, ProgressReport } from '#lib/shared/rankings/progress.ts';
import type { HandResults } from './handResults';
import { improvementsOf, weeksOf, type PlaySample } from './progressRules';
import { playerRecord, type PlayerRow } from './rankingRecords';

interface StoredSample {
	accuracy: number;
	stars: number;
	noteCount: number;
	playedSeconds: number;
	handResults?: HandResults;
	receivedAt: { toDate(): Date };
}

function sampleOf(stored: StoredSample): PlaySample {
	const { accuracy, stars, noteCount, playedSeconds, handResults, receivedAt } = stored;
	return {
		playedAt: receivedAt.toDate(),
		accuracy,
		stars,
		notesPerSecond: noteCount / Math.max(1, playedSeconds),
		handResults
	};
}

export class PlayProgress {
	constructor(
		private readonly surreal: Surreal,
		private readonly now: () => Date
	) {}

	/** Only ever for the player themselves. Undefined unless they allowed it. */
	async of(userId: string, range: ProgressRange): Promise<ProgressReport | undefined> {
		const player = await queryFirst<PlayerRow>(
			this.surreal,
			surql`SELECT * FROM ${playerRecord(userId)}`
		);
		if (!player?.progressAllowedAt) return undefined;
		const samples = await this.samplesOf(userId);
		const now = this.now();
		return {
			playCount: samples.length,
			weeks: weeksOf(samples, range, now),
			improvements: improvementsOf(samples, range, now)
		};
	}

	private async samplesOf(userId: string): Promise<PlaySample[]> {
		const rows = await queryRows<StoredSample>(
			this.surreal,
			surql`SELECT accuracy, handResults, receivedAt, chart.stars AS stars,
				chart.noteCount AS noteCount, chart.playedSeconds AS playedSeconds
				FROM play WHERE user = ${userRecord(userId)} AND verification != 'rejected'
				ORDER BY receivedAt`
		);
		return rows.map(sampleOf);
	}
}
