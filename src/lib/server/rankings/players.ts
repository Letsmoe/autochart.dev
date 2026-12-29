/** Who takes part in the rankings. A record exists exactly as long as the player agrees. */
import { surql, type BoundQuery, type RecordId, type Surreal } from 'surrealdb';
import { removePlayBadges } from '#lib/server/badges/badgeService.ts';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { levelRecord, userRecord } from '#lib/server/levels/levelRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { consentVersion } from '#lib/shared/rankings/consent.ts';
import { isCountry } from '#lib/shared/rankings/countries.ts';
import { playerRecord, type PlayerRow } from './rankingRecords';
import type { Recordings } from './recordings';
import { sendRecord } from './scoreLinks';
import type { Standings } from './standings';
import { entryRecord } from './verificationQueue';

export interface Participation {
	hasAgreed: boolean;
	/** ISO 8601 */
	agreedAt?: string;
	country?: string;
	/** Whether the sabers' movement may be learned from the player's recordings. */
	allowsTraining: boolean;
	/** Whether levels may be suggested to the player from their plays. */
	allowsDifficultyAdvice: boolean;
	/** Whether the player is shown how they get better. */
	allowsProgress: boolean;
	/** Whether makers of levels may see counted together where the player missed. */
	allowsHints: boolean;
	isExcluded: boolean;
}

export interface ExcludedPlayer {
	id: string;
	name: string;
	/** ISO 8601 */
	excludedAt: string;
}

interface StoredPlay {
	id: RecordId;
	chart: RecordId;
	user: RecordId;
	recording?: string;
}

export class Players {
	constructor(
		private readonly surreal: Surreal,
		private readonly recordings: Recordings,
		private readonly standings: Standings
	) {}

	async participation(userId: string): Promise<Participation> {
		const player = await queryFirst<PlayerRow & { consentedAt: { toISOString(): string } }>(
			this.surreal,
			surql`SELECT * FROM ${playerRecord(userId)}`
		);
		const isExcluded = await this.isExcluded(userId);
		if (!player || player.consentVersion !== consentVersion) {
			const nothingAllowed = {
				allowsTraining: false,
				allowsDifficultyAdvice: false,
				allowsProgress: false,
				allowsHints: false
			};
			return { hasAgreed: false, ...nothingAllowed, isExcluded };
		}
		return {
			hasAgreed: true,
			agreedAt: player.consentedAt.toISOString(),
			country: player.country,
			allowsTraining: player.trainingAllowedAt !== undefined,
			allowsDifficultyAdvice: player.difficultyAllowedAt !== undefined,
			allowsProgress: player.progressAllowedAt !== undefined,
			allowsHints: player.hintsAllowedAt !== undefined,
			isExcluded
		};
	}

	async setTraining(userId: string, isAllowed: boolean): Promise<void> {
		let allowedAt: Date | undefined;
		if (isAllowed) allowedAt = new Date();
		await this.surreal.query(
			surql`UPDATE ${playerRecord(userId)} SET trainingAllowedAt = ${allowedAt}`
		);
	}

	async setDifficultyAdvice(userId: string, isAllowed: boolean): Promise<void> {
		let allowedAt: Date | undefined;
		if (isAllowed) allowedAt = new Date();
		await this.surreal.query(
			surql`UPDATE ${playerRecord(userId)} SET difficultyAllowedAt = ${allowedAt}`
		);
	}

	/** Stopping deletes what was kept for it. */
	async setProgress(userId: string, isAllowed: boolean): Promise<void> {
		let allowedAt: Date | undefined;
		if (isAllowed) allowedAt = new Date();
		await this.surreal.query(
			surql`UPDATE ${playerRecord(userId)} SET progressAllowedAt = ${allowedAt}`
		);
		if (isAllowed) return;
		await this.surreal.query(
			surql`UPDATE play SET handResults = NONE WHERE user = ${userRecord(userId)}`
		);
	}

	/** Stopping takes what was kept of the player's plays out again, except on their own levels. */
	async setHints(userId: string, isAllowed: boolean): Promise<void> {
		let allowedAt: Date | undefined;
		if (isAllowed) allowedAt = new Date();
		await this.surreal.query(
			surql`UPDATE ${playerRecord(userId)} SET hintsAllowedAt = ${allowedAt}`
		);
		if (isAllowed) return;
		const user = userRecord(userId);
		await this.surreal.query(
			surql`UPDATE play SET noteResults = NONE WHERE user = ${user} AND chart.author != ${user}`
		);
	}

	/** `version` is the text the player saw. */
	async agree(userId: string, version: number): Promise<void> {
		if (version !== consentVersion) {
			throw new RequestError(409, 'The text has changed. Load the page again and read it.');
		}
		const player = {
			user: userRecord(userId),
			consentedAt: new Date(),
			consentVersion: version,
			excluded: await this.isExcluded(userId)
		};
		await this.surreal.query(surql`UPSERT ${playerRecord(userId)} MERGE ${player}`);
	}

	/** Takes the player off all boards at once, with everything that was sent. */
	async withdraw(userId: string): Promise<void> {
		const user = userRecord(userId);
		await this.surreal.query(surql`DELETE ${playerRecord(userId)}`);
		await this.surreal.query(surql`DELETE playTicket WHERE user = ${user}`);
		await removePlayBadges(this.surreal, userId);
		const plays = await this.removePlays(surql`user = ${user}`);
		const charts = new Map(plays.map(({ chart }) => [String(chart), chart]));
		for (const chart of charts.values()) await this.standings.refreshChart(chart);
	}

	/** Everything about a level that is deleted. */
	async removeLevel(levelId: string): Promise<void> {
		const level = levelRecord(levelId);
		const plays = await this.removePlays(surql`level = ${level}`);
		const charts = await queryRows<{ id: RecordId }>(
			this.surreal,
			surql`DELETE chart WHERE level = ${level} RETURN BEFORE`
		);
		for (const { id } of charts) await this.surreal.query(surql`DELETE ${entryRecord(id)}`);
		const users = new Map(plays.map(({ user }) => [String(user), user]));
		for (const user of users.values()) await this.standings.refreshTotal(user);
	}

	async setCountry(userId: string, country: string): Promise<void> {
		let chosen: string | undefined;
		if (country !== '') chosen = country;
		if (chosen !== undefined && !isCountry(chosen)) {
			throw new RequestError(400, 'Choose a country from the list.');
		}
		await this.surreal.query(surql`UPDATE ${playerRecord(userId)} SET country = ${chosen}`);
	}

	/** Everything of an account that is deleted. */
	async removeAllOf(userId: string): Promise<void> {
		const user = userRecord(userId);
		await this.withdraw(userId);
		await this.surreal.query(surql`DELETE ${sendRecord(userId)}`);
		await this.surreal.query(surql`DELETE rankingExclusion WHERE user = ${user}`);
		await this.surreal.query(surql`UPDATE playReport SET reporter = NONE WHERE reporter = ${user}`);
	}

	/** `condition` is the one after WHERE. */
	private async removePlays(condition: BoundQuery): Promise<StoredPlay[]> {
		const query = surql`SELECT id, chart, user, recording FROM play WHERE `.append(condition);
		const plays = await queryRows<StoredPlay>(this.surreal, query);
		for (const play of plays) {
			await this.recordings.remove(play);
			await this.surreal.query(surql`DELETE playReport WHERE play = ${play.id}`);
			await this.removeLinks(play.id);
			await this.surreal.query(surql`DELETE ${entryRecord(play.id)}`);
			await this.surreal.query(surql`DELETE ${play.id}`);
		}
		return plays;
	}

	private async removeLinks(play: RecordId): Promise<void> {
		await this.surreal.query(
			surql`DELETE scoreLinkSend
				WHERE link IN (SELECT VALUE id FROM scoreLink WHERE play = ${play})`
		);
		await this.surreal.query(surql`DELETE scoreLink WHERE play = ${play}`);
	}

	async exclude(userId: string): Promise<void> {
		const user = userRecord(userId);
		if (await this.isExcluded(userId)) {
			throw new RequestError(409, 'This player is excluded already.');
		}
		await this.surreal.query(surql`CREATE rankingExclusion CONTENT ${{ user }}`);
		await this.applyExclusion(userId, true);
	}

	async readmit(userId: string): Promise<void> {
		if (!(await this.isExcluded(userId))) {
			throw new RequestError(409, 'This player is not excluded.');
		}
		await this.surreal.query(surql`DELETE rankingExclusion WHERE user = ${userRecord(userId)}`);
		await this.applyExclusion(userId, false);
	}

	async listExcluded(): Promise<ExcludedPlayer[]> {
		return queryRows<ExcludedPlayer>(
			this.surreal,
			surql`SELECT record::id(user) AS id, user.name AS name, <string> createdAt AS excludedAt
				FROM rankingExclusion ORDER BY excludedAt DESC`
		);
	}

	private async applyExclusion(userId: string, excluded: boolean): Promise<void> {
		const user = userRecord(userId);
		await this.surreal.query(surql`UPDATE ${playerRecord(userId)} SET excluded = ${excluded}`);
		const charts = await queryRows<RecordId>(
			this.surreal,
			surql`SELECT VALUE chart FROM play WHERE user = ${user} GROUP BY chart`
		);
		for (const chart of charts) await this.standings.refreshPlays(chart, user);
	}

	private async isExcluded(userId: string): Promise<boolean> {
		const exclusion = await queryFirst(
			this.surreal,
			surql`SELECT id FROM rankingExclusion WHERE user = ${userRecord(userId)}`
		);
		return exclusion !== undefined;
	}
}
