/**
 * Suggestions from a player's own plays, for that player only. Nothing is read for players who have not
 * switched them on.
 */
import { BoundQuery, surql, type DateTime, type RecordId } from 'surrealdb';
import { queryFirst, queryRows, type Queryable } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import { findLevel, levelRecord, toCard, userRecord } from '#lib/server/levels/levelRecords.ts';
import { recommendationField, recommendedFirst } from '#lib/server/levels/recommendation.ts';
import { matchingLevels, type SearchFilters } from '#lib/server/levels/search.ts';
import type { LevelCard } from '#lib/shared/catalogue.ts';
import { consentVersion } from '#lib/shared/rankings/consent.ts';
import {
	difficultyKey,
	difficultyRules,
	fitOf,
	skillOf,
	type DifficultyPlay,
	type Fit,
	type Skill
} from '#lib/shared/rankings/ownDifficulty.ts';
import { playerRecord } from './rankingRecords';

export type Advice = { state: 'notTakingPart' } | { state: 'off' } | ({ state: 'on' } & Skill);

export interface Suggestion {
	level: LevelCard;
	characteristic: string;
	difficulty: string;
	stars: number;
}

export interface Suggestions {
	nextSteps: Suggestion[];
	comfortable: Suggestion[];
}

export type LevelFits = Record<string, Fit>;

export const suggestionCounts = { nextSteps: 12, comfortable: 6 };
const playsRead = 300;

interface PlayedRow extends Omit<DifficultyPlay, 'chartId' | 'playedAt'> {
	chart: RecordId;
	level: RecordId;
	receivedAt: DateTime;
}

interface ChartStars {
	level: RecordId;
	characteristic: string;
	difficulty: string;
	stars: number;
	versionNumber: number;
}

interface Candidate {
	id: string;
	versionNumber: number;
}

type Chosen = Candidate & { chart: ChartStars };

async function readPlays(database: Queryable, userId: string): Promise<PlayedRow[]> {
	return queryRows<PlayedRow>(
		database,
		surql`SELECT chart, level, accuracy, missCount, receivedAt, chart.stars AS stars,
			chart.noteCount AS noteCount FROM play
			WHERE user = ${userRecord(userId)} AND verification != 'rejected'
			ORDER BY receivedAt DESC LIMIT ${playsRead}`
	);
}

function skillFrom(rows: PlayedRow[], now: Date): Skill {
	const plays = rows.map(({ chart, receivedAt, ...play }) => ({
		...play,
		chartId: idOf(chart),
		playedAt: receivedAt.toDate()
	}));
	return skillOf(plays, now);
}

export async function readAdvice(database: Queryable, userId: string, now: Date): Promise<Advice> {
	const player = await queryFirst<{ consentVersion: number; difficultyAllowedAt?: DateTime }>(
		database,
		surql`SELECT consentVersion, difficultyAllowedAt FROM ${playerRecord(userId)}`
	);
	if (player?.consentVersion !== consentVersion) return { state: 'notTakingPart' };
	if (player.difficultyAllowedAt === undefined) return { state: 'off' };
	return { state: 'on', ...skillFrom(await readPlays(database, userId), now) };
}

/** Of the listed levels that pass the filters, the best recommended first. */
async function candidates(
	database: Queryable,
	userId: string,
	filters: SearchFilters
): Promise<Candidate[]> {
	const query = new BoundQuery(
		`SELECT record::id(id) AS id, versionNumber, publishedAt, ${recommendationField} FROM level`
	)
		.append(await matchingLevels(database, filters))
		.append(surql` AND owner != ${userRecord(userId)}`)
		.append(new BoundQuery(` ORDER BY ${recommendedFirst}`));
	return queryRows<Candidate>(database, query);
}

async function chartsBetween(
	database: Queryable,
	lowest: number,
	highest: number,
	difficulty: string
): Promise<Map<string, ChartStars[]>> {
	const query = surql`SELECT level, characteristic, difficulty, stars, versionNumber FROM chart
		WHERE stars >= ${lowest} AND stars <= ${highest}`;
	if (difficulty) query.append(surql` AND difficulty = ${difficulty}`);
	const charts = new Map<string, ChartStars[]>();
	for (const chart of await queryRows<ChartStars>(database, query)) {
		const levelId = idOf(chart.level);
		const known = charts.get(levelId) || [];
		known.push(chart);
		charts.set(levelId, known);
	}
	return charts;
}

interface Choice {
	count: number;
	lowest: number;
	highest: number;
	/** Levels that are played already or listed elsewhere. */
	excluded: Set<string>;
}

/** The chart of the level's current version that is in the range and closest to the skill. */
function chartFor(
	level: Candidate,
	charts: ChartStars[],
	{ lowest, highest }: Choice,
	skillStars: number
): ChartStars | undefined {
	const fitting = charts.filter(
		({ stars, versionNumber }) =>
			versionNumber === level.versionNumber && stars >= lowest && stars <= highest
	);
	fitting.sort(
		(first, second) => Math.abs(first.stars - skillStars) - Math.abs(second.stars - skillStars)
	);
	return fitting[0];
}

function choose(
	levels: Candidate[],
	charts: Map<string, ChartStars[]>,
	choice: Choice,
	skillStars: number
): Chosen[] {
	const chosen: Chosen[] = [];
	for (const level of levels) {
		if (chosen.length === choice.count) break;
		if (choice.excluded.has(level.id)) continue;
		const chart = chartFor(level, charts.get(level.id) || [], choice, skillStars);
		if (chart) chosen.push({ ...level, chart });
	}
	return chosen;
}

async function toSuggestions(database: Queryable, chosen: Chosen[]): Promise<Suggestion[]> {
	const found = await Promise.all(chosen.map(({ id }) => findLevel(database, id)));
	return chosen.flatMap(({ chart }, index) => {
		const level = found[index];
		if (!level) return [];
		const { characteristic, difficulty, stars } = chart;
		return [{ level: toCard(level), characteristic, difficulty, stars }];
	});
}

export async function suggestLevels(
	database: Queryable,
	userId: string,
	skillStars: number,
	filters: SearchFilters
): Promise<Suggestions> {
	const lowest = skillStars - difficultyRules.comfortableBelow;
	const highest = skillStars + difficultyRules.stepAbove;
	const [levels, charts, plays] = await Promise.all([
		candidates(database, userId, filters),
		chartsBetween(database, lowest, highest, filters.difficulty),
		readPlays(database, userId)
	]);
	const excluded = new Set(plays.map(({ level }) => idOf(level)));
	const above = { count: suggestionCounts.nextSteps, lowest: skillStars, highest, excluded };
	const nextSteps = choose(levels, charts, above, skillStars);
	for (const { id } of nextSteps) excluded.add(id);
	const below = { count: suggestionCounts.comfortable, lowest, highest: skillStars, excluded };
	const comfortable = choose(levels, charts, below, skillStars);
	return {
		nextSteps: await toSuggestions(database, nextSteps),
		comfortable: await toSuggestions(database, comfortable)
	};
}

async function fitsOfLevel(
	database: Queryable,
	levelId: string,
	skillStars: number
): Promise<LevelFits> {
	const level = levelRecord(levelId);
	const charts = await queryRows<ChartStars>(
		database,
		surql`SELECT characteristic, difficulty, stars FROM chart
			WHERE level = ${level} AND versionNumber = ${level}.versionNumber`
	);
	const fits: LevelFits = {};
	for (const { characteristic, difficulty, stars } of charts) {
		fits[difficultyKey({ characteristic, name: difficulty })] = fitOf(stars, skillStars);
	}
	return fits;
}

/** Per level, how each of its rated difficulties suits somebody of this skill. */
export async function readFits(
	database: Queryable,
	advice: Advice,
	levelIds: string[]
): Promise<Record<string, LevelFits>> {
	if (advice.state !== 'on' || !advice.isKnown) return {};
	const fits = await Promise.all(
		levelIds.map((levelId) => fitsOfLevel(database, levelId, advice.stars))
	);
	return Object.fromEntries(levelIds.map((levelId, index) => [levelId, fits[index]]));
}
