/** Rates the difficulties of public levels and finds the one a play belongs to. */
import { BoundQuery, surql, type Surreal } from 'surrealdb';
import { readLevel, TempoMap, type Difficulty } from '#lib/level/index.ts';
import { playedSeconds } from '#lib/rating/chartFeatures.ts';
import { starsOf, starsVersion } from '#lib/rating/starRating.ts';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import {
	findLevel,
	levelRecord,
	userRecord,
	type LevelRow
} from '#lib/server/levels/levelRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { MissedNote } from '#lib/shared/rankings/missedNotes.ts';
import type { BlobStorage } from '#lib/server/storage/blobStorage.ts';
import { chartObjects, maxScoreOf, type ChartObject } from './chartObjects';
import { chartRecord, isOnSite, newRankingId, type ChartRow } from './rankingRecords';

export interface ChartName {
	levelHash: string;
	characteristic: string;
	difficulty: string;
}

const levelsPerRun = 200;

function chartFields(difficulty: Difficulty, beatsPerMinute: number) {
	return {
		stars: starsOf(difficulty, beatsPerMinute),
		starsVersion,
		noteCount: difficulty.beatmap.notes.length,
		playedSeconds: playedSeconds(difficulty, beatsPerMinute),
		maxScore: maxScoreOf(chartObjects(difficulty, beatsPerMinute))
	};
}

export class Charts {
	constructor(
		private readonly surreal: Surreal,
		private readonly storage: BlobStorage
	) {}

	/** Levels whose current version has no stars yet, or stars of another version. */
	async unratedLevels(): Promise<string[]> {
		return queryRows<string>(
			this.surreal,
			surql`SELECT VALUE record::id(id) FROM level
				WHERE visibility = 'public' AND filesPurged != true AND count(
					SELECT id FROM chart WHERE level = $parent.id
						AND versionNumber = $parent.versionNumber AND starsVersion = ${starsVersion}
				) = 0 LIMIT ${levelsPerRun}`
		);
	}

	/** Returns the ids of the level's charts, those of older versions included. */
	async rate(levelId: string): Promise<string[]> {
		const level = await findLevel(this.surreal, levelId);
		if (!level || level.filesPurged) return [];
		const archive = await this.storage.get(level.archiveHash);
		if (!archive) return [];
		const { info, difficulties } = await readLevel(archive);
		for (const difficulty of difficulties) {
			await this.store(level, difficulty, info.beatsPerMinute);
		}
		return queryRows<string>(
			this.surreal,
			surql`SELECT VALUE record::id(id) FROM chart WHERE level = ${levelRecord(levelId)}`
		);
	}

	async find({ levelHash, characteristic, difficulty }: ChartName): Promise<ChartRow> {
		const chart = await queryFirst<ChartRow>(
			this.surreal,
			surql`SELECT *, level.publishedAt AS publishedAt FROM chart
				WHERE archiveHash = ${levelHash} AND characteristic = ${characteristic}
					AND difficulty = ${difficulty} AND `.append(
				new BoundQuery(`${isOnSite} ORDER BY publishedAt LIMIT 1`)
			)
		);
		if (!chart) throw new RequestError(404, 'This version of the level is not on the site.');
		return chart;
	}

	async objectsOf(chart: ChartRow): Promise<ChartObject[]> {
		const { difficulty, beatsPerMinute } = await this.difficultyOf(chart);
		return chartObjects(difficulty, beatsPerMinute);
	}

	/** The notes in the order of `objectsOf`; undefined once the files are gone. */
	async notesOf(chart: ChartRow): Promise<Omit<MissedNote, 'missShare'>[] | undefined> {
		let found;
		try {
			found = await this.difficultyOf(chart);
		} catch (error) {
			if (error instanceof RequestError) return undefined;
			throw error;
		}
		const { notes, bpmEvents } = found.difficulty.beatmap;
		const tempo = new TempoMap(found.beatsPerMinute, bpmEvents);
		return notes
			.map((note) => ({ note, seconds: tempo.seconds(note.beat) }))
			.sort((first, second) => first.seconds - second.seconds)
			.map(({ note: { x, y, color, direction }, seconds }) => {
				return { milliseconds: Math.round(seconds * 1000), x, y, color, direction };
			});
	}

	private async difficultyOf(chart: ChartRow) {
		const archive = await this.storage.get(chart.archiveHash);
		if (!archive) throw new RequestError(404, 'The files of this level are gone.');
		const { info, difficulties } = await readLevel(archive);
		const difficulty = difficulties.find(
			({ characteristic, name }) =>
				characteristic === chart.characteristic && name === chart.difficulty
		);
		if (!difficulty) throw new RequestError(404, 'The level has no such difficulty.');
		return { difficulty, beatsPerMinute: info.beatsPerMinute };
	}

	private async store(level: LevelRow, difficulty: Difficulty, beatsPerMinute: number) {
		const fields = chartFields(difficulty, beatsPerMinute);
		const { versionNumber, archiveHash } = level;
		const record = levelRecord(level.id);
		const { characteristic, name } = difficulty;
		const known = await queryFirst<ChartRow>(
			this.surreal,
			surql`SELECT * FROM chart WHERE level = ${record} AND versionNumber = ${versionNumber}
				AND characteristic = ${characteristic} AND difficulty = ${name}`
		);
		if (known) {
			await this.surreal.query(surql`UPDATE ${known.id} MERGE ${fields}`);
			return;
		}
		const chart = {
			...fields,
			level: record,
			author: userRecord(level.ownerId),
			versionNumber,
			archiveHash,
			characteristic,
			difficulty: name
		};
		await this.surreal.query(surql`CREATE ${chartRecord(newRankingId())} CONTENT ${chart}`);
	}
}
