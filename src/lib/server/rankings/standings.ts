/**
 * Works out what counts: which play of a player is on a board, which charts are ranked, and the totals. All of it
 * is stored, so that boards only read an index. Every function here has to run under the lock of `Rankings`.
 */
import { BoundQuery, surql, type RecordId, type Surreal } from 'surrealdb';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import { grooveOf, totalGroove } from '#lib/shared/rankings/groove.ts';
import {
	chartVerification,
	playVerification,
	rankedChart,
	type VerificationReason
} from '#lib/shared/rankings/rankingRules.ts';
import { isCleared, isOnSite, playerRecord, type ChartRow, type PlayRow } from './rankingRecords';
import type { VerificationQueue } from './verificationQueue';

interface ChartWithLevel extends ChartRow {
	isOnSite: boolean;
}

/** Weighted plays beyond this one add less than a thousandth of a star. */
const playsInTotal = 300;

export class Standings {
	constructor(
		private readonly surreal: Surreal,
		private readonly queue: VerificationQueue
	) {}

	/** After a play was added, decided or removed. */
	async refreshPlays(chart: RecordId, user: RecordId): Promise<void> {
		await this.choosePlays(chart, user);
		await this.refreshChart(chart);
		await this.refreshTotal(user);
	}

	/** After anything changed that may make a chart ranked, or no longer. */
	async refreshChart(chart: RecordId): Promise<void> {
		const before = await this.findChart(chart);
		if (!before) return;
		const playerCount = await this.countPlayers(before);
		const current = { ...before, playerCount };
		await this.surreal.query(surql`UPDATE ${chart} SET playerCount = ${playerCount}`);
		const isEligible = this.isEligible(current);
		if (isEligible) await this.askForChart(current);
		const after = await this.findChart(chart);
		if (!after) return;
		const isRanked = isEligible && isCleared(after.verification);
		await this.surreal.query(surql`UPDATE ${chart} SET isRanked = ${isRanked}`);
		await this.refreshGroove({ ...after, isRanked });
	}

	/** Charts whose level has been published, hidden, taken down or replaced since they were looked at. */
	async outdatedCharts(): Promise<RecordId[]> {
		return queryRows<RecordId>(
			this.surreal,
			surql`SELECT VALUE id FROM chart WHERE playerCount >= ${rankedChart.fewestPlayers}
				AND verification NOT IN ['waiting', 'postponed', 'rejected']
				AND playedSeconds >= ${rankedChart.shortestSeconds}
				AND noteCount >= ${rankedChart.fewestNotes}
				AND isRanked != `.append(new BoundQuery(isOnSite))
		);
	}

	async refreshTotal(user: RecordId): Promise<void> {
		const counting = await queryRows<{ groove: number; accuracy: number }>(
			this.surreal,
			surql`SELECT groove, accuracy FROM play WHERE user = ${user} AND isCounting = true
				AND groove > 0 ORDER BY groove DESC`
		);
		const all = await queryFirst<{ total: number }>(
			this.surreal,
			surql`SELECT count() AS total FROM play
				WHERE user = ${user} AND verification != 'rejected' GROUP ALL`
		);
		const grooves = counting.slice(0, playsInTotal).map(({ groove }) => groove);
		const accuracies = counting.reduce((sum, { accuracy }) => sum + accuracy, 0);
		await this.surreal.query(
			surql`UPDATE ${playerRecord(idOf(user))}
				SET groove = ${totalGroove(grooves)}, countingPlays = ${counting.length},
				playCount = ${all?.total || 0},
				averageAccuracy = ${accuracies / Math.max(1, counting.length)}`
		);
	}

	/** The best play that is not removed is on the board; the best one nobody has to check counts. */
	async choosePlays(chart: RecordId, user: RecordId): Promise<void> {
		const player = await queryFirst<{ excluded: boolean }>(
			this.surreal,
			surql`SELECT excluded FROM ${playerRecord(idOf(user))}`
		);
		const plays = await queryRows<PlayRow>(
			this.surreal,
			surql`SELECT * FROM play WHERE chart = ${chart} AND user = ${user}
				ORDER BY score DESC, receivedAt ASC`
		);
		let best: PlayRow | undefined;
		let counting: PlayRow | undefined;
		if (player !== undefined && !player.excluded) {
			best = plays.find(({ verification }) => verification !== 'rejected');
			counting = plays.find(({ verification }) => isCleared(verification));
		}
		for (const play of plays) {
			const isBest = play === best;
			const isCounting = play === counting;
			if (play.isBest === isBest && play.isCounting === isCounting) continue;
			await this.surreal.query(
				surql`UPDATE ${play.id} SET isBest = ${isBest}, isCounting = ${isCounting}`
			);
		}
	}

	private async findChart(chart: RecordId): Promise<ChartWithLevel | undefined> {
		return queryFirst<ChartWithLevel>(
			this.surreal,
			new BoundQuery(`SELECT *, ${isOnSite} AS isOnSite FROM `).append(surql`${chart}`)
		);
	}

	private async countPlayers({ id, author }: ChartRow): Promise<number> {
		const players = await queryRows(
			this.surreal,
			surql`SELECT VALUE id FROM play
				WHERE chart = ${id} AND isBest = true AND user != ${author}`
		);
		return players.length;
	}

	private isEligible(chart: ChartWithLevel): boolean {
		return (
			chart.isOnSite &&
			chart.playedSeconds >= rankedChart.shortestSeconds &&
			chart.noteCount >= rankedChart.fewestNotes &&
			chart.playerCount >= rankedChart.fewestPlayers
		);
	}

	private async askForChart(chart: ChartRow): Promise<void> {
		const reasons: VerificationReason[] = [];
		if (chart.stars >= chartVerification.stars) reasons.push('manyStars');
		if (await this.isAmongMostPlayed(chart)) reasons.push('mostPlayed');
		await this.queue.askForChart(chart, reasons);
	}

	private async isAmongMostPlayed({ id, playerCount }: ChartRow): Promise<boolean> {
		if (playerCount < chartVerification.mostPlayedFewestPlayers) return false;
		const ahead = await queryRows(
			this.surreal,
			surql`SELECT VALUE id FROM chart WHERE isRanked = true AND playerCount > ${playerCount}
				AND id != ${id} LIMIT ${chartVerification.mostPlayedCharts}`
		);
		return ahead.length < chartVerification.mostPlayedCharts;
	}

	/** Also brings the totals of everybody up to date whose play changed. */
	private async refreshGroove(chart: ChartRow): Promise<void> {
		const plays = await queryRows<PlayRow>(
			this.surreal,
			surql`SELECT * FROM play WHERE chart = ${chart.id} ORDER BY score DESC, receivedAt ASC`
		);
		const changed = new Map<string, RecordId>();
		for (const play of plays) {
			const groove = this.grooveOn(chart, play);
			if (groove === play.groove) continue;
			await this.surreal.query(surql`UPDATE ${play.id} SET groove = ${groove}`);
			play.groove = groove;
			changed.set(idOf(play.user), play.user);
		}
		if (chart.isRanked) await this.askForPlays(plays, changed);
		for (const user of changed.values()) await this.refreshTotal(user);
	}

	private grooveOn(chart: ChartRow, play: PlayRow): number {
		if (!chart.isRanked || idOf(play.user) === idOf(chart.author)) return 0;
		return grooveOf(chart.stars, play.accuracy);
	}

	/** `plays` are all of a ranked chart, best first. */
	private async askForPlays(plays: PlayRow[], changed: Map<string, RecordId>): Promise<void> {
		const board = plays.filter(({ isBest }) => isBest);
		for (const [index, play] of board.entries()) {
			if (play.verification !== undefined || play.groove === 0) continue;
			const reasons = await this.reasonsFor(play, index + 1);
			if (reasons.length === 0) continue;
			await this.queue.askForPlay(play, reasons);
			await this.choosePlays(play.chart, play.user);
			changed.set(idOf(play.user), play.user);
		}
	}

	private async reasonsFor(play: PlayRow, place: number): Promise<VerificationReason[]> {
		const reasons: VerificationReason[] = [];
		if (place <= playVerification.placesOfChart) reasons.push('topOfChart');
		if (await this.isBestOfPlayer(play)) reasons.push('bestOfPlayer');
		if (await this.movesUpAtTheTop(play)) reasons.push('topOfSite');
		return reasons;
	}

	private async isBestOfPlayer({ id, user, groove }: PlayRow): Promise<boolean> {
		if (groove < playVerification.bestPlayGroove) return false;
		const better = await queryFirst(
			this.surreal,
			surql`SELECT id FROM play WHERE user = ${user} AND isBest = true
				AND groove > ${groove} AND id != ${id} LIMIT 1`
		);
		return better === undefined;
	}

	/** Whether the play gives its player a better place among the first of the site. */
	private async movesUpAtTheTop({ id, user }: PlayRow): Promise<boolean> {
		const plays = await queryRows<{ id: RecordId; groove: number }>(
			this.surreal,
			surql`SELECT id, groove FROM play
				WHERE user = ${user} AND isBest = true AND groove > 0`
		);
		const withPlay = totalGroove(plays.map(({ groove }) => groove));
		const others = plays.filter((other) => idOf(other.id) !== idOf(id));
		const without = totalGroove(others.map(({ groove }) => groove));
		const place = await this.placeOf(user, withPlay);
		return place <= playVerification.placesOfSite && place < (await this.placeOf(user, without));
	}

	private async placeOf(user: RecordId, groove: number): Promise<number> {
		if (groove === 0) return Infinity;
		const ahead = await queryRows(
			this.surreal,
			surql`SELECT VALUE id FROM rankingPlayer WHERE excluded = false
				AND groove > ${groove} AND user != ${user} LIMIT ${playVerification.placesOfSite}`
		);
		return ahead.length + 1;
	}
}
