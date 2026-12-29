/**
 * What the maker of a level learns about where it is missed. Others' plays count only with their permission
 * and from enough different players; otherwise the maker sees their own plays.
 */
import { surql, type Surreal } from 'surrealdb';
import { queryRows } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import { findLevel, levelRecord, userRecord } from '#lib/server/levels/levelRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { consentVersion } from '#lib/shared/rankings/consent.ts';
import type { MissedDifficulty, MissedNote } from '#lib/shared/rankings/missedNotes.ts';
import type { Charts } from './charts';
import { noteShares, type PlayResults } from './noteResults';
import type { ChartRow } from './rankingRecords';

export const playersNeeded = 5;
const playsCounted = 2000;

interface CountedPlay extends PlayResults {
	chartId: string;
}

interface Source {
	chart: ChartRow;
	plays: PlayResults[];
	isFromOthers: boolean;
}

interface LevelPlays {
	ownerId: string;
	charts: ChartRow[];
	plays: CountedPlay[];
}

function othersPlays({ ownerId, plays }: LevelPlays, chart: ChartRow): PlayResults[] {
	const chartId = idOf(chart.id);
	return plays.filter((play) => play.chartId === chartId && play.userId !== ownerId);
}

function ownPlays({ ownerId, plays }: LevelPlays, chart: ChartRow): PlayResults[] {
	const chartId = idOf(chart.id);
	return plays.filter((play) => play.chartId === chartId && play.userId === ownerId);
}

/**
 * The newest version that enough others played, else the newest one the maker played. `charts` are those of one
 * difficulty, newest first.
 */
function sourceOf(levelPlays: LevelPlays, charts: ChartRow[]): Source | undefined {
	for (const chart of charts) {
		const plays = othersPlays(levelPlays, chart);
		const playerCount = new Set(plays.map(({ userId }) => userId)).size;
		if (playerCount >= playersNeeded) return { chart, plays, isFromOthers: true };
	}
	for (const chart of charts) {
		const plays = ownPlays(levelPlays, chart);
		if (plays.length > 0) return { chart, plays, isFromOthers: false };
	}
	return undefined;
}

function byDifficulty(charts: ChartRow[]): ChartRow[][] {
	const groups = new Map<string, ChartRow[]>();
	for (const chart of charts) {
		const name = `${chart.characteristic}/${chart.difficulty}`;
		const group = groups.get(name) || [];
		group.push(chart);
		groups.set(name, group);
	}
	return [...groups.values()];
}

export class MissedNotes {
	constructor(
		private readonly surreal: Surreal,
		private readonly charts: Charts
	) {}

	/** Only for the level's maker; others get the same answer as for a level that does not exist. */
	async of(userId: string, levelId: string): Promise<MissedDifficulty[]> {
		const level = await findLevel(this.surreal, levelId);
		if (!level || level.ownerId !== userId) {
			throw new RequestError(404, 'There is no such level among yours.');
		}
		const levelPlays = {
			ownerId: userId,
			charts: await this.chartsOf(levelId),
			plays: await this.playsOf(levelId, userId)
		};
		const found: MissedDifficulty[] = [];
		for (const charts of byDifficulty(levelPlays.charts)) {
			const source = sourceOf(levelPlays, charts);
			if (source) found.push(...(await this.missedOf(source)));
		}
		return found;
	}

	private chartsOf(levelId: string): Promise<ChartRow[]> {
		return queryRows<ChartRow>(
			this.surreal,
			surql`SELECT * FROM chart WHERE level = ${levelRecord(levelId)} ORDER BY versionNumber DESC`
		);
	}

	/** The maker's own plays and those of players who allow it; rejected ones never count. */
	private async playsOf(levelId: string, ownerId: string): Promise<CountedPlay[]> {
		const owner = userRecord(ownerId);
		const rows = await queryRows<{
			chart: ChartRow['id'];
			user: ChartRow['author'];
			noteResults: ArrayBuffer;
		}>(
			this.surreal,
			surql`SELECT chart, user, noteResults, receivedAt FROM play
				WHERE level = ${levelRecord(levelId)} AND noteResults != NONE AND verification != 'rejected'
					AND (user = ${owner} OR user IN (SELECT VALUE user FROM rankingPlayer
						WHERE hintsAllowedAt != NONE AND excluded = false
							AND consentVersion = ${consentVersion} AND user.suspended != true))
				ORDER BY receivedAt DESC LIMIT ${playsCounted}`
		);
		return rows.map(({ chart, user, noteResults }) => ({
			chartId: idOf(chart),
			userId: idOf(user),
			noteResults: new Uint8Array(noteResults)
		}));
	}

	/** Empty if the files of that version are deleted by now. */
	private async missedOf({ chart, plays, isFromOthers }: Source): Promise<MissedDifficulty[]> {
		const notes = await this.charts.notesOf(chart);
		if (!notes) return [];
		let needed = 1;
		if (isFromOthers) needed = playersNeeded;
		const shares = noteShares(plays, notes.length);
		const missed: MissedNote[] = [];
		notes.forEach((note, index) => {
			const { playerCount, missShare } = shares[index];
			if (playerCount >= needed && missShare > 0) missed.push({ ...note, missShare });
		});
		const { characteristic, difficulty } = chart;
		return [{ characteristic, difficulty, isFromOthers, notes: missed }];
	}
}
