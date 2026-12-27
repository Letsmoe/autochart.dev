import { type RecordId, surql, type Surreal } from 'surrealdb';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows, retryOnConflict } from '#lib/server/db/client.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { createLock } from '#lib/server/storage/lock.ts';
import type { Rating } from '#lib/shared/catalogue.ts';
import { isOwner } from './access';
import { levelRecord, userRecord, type LevelRow } from './levelRecords';
import { ratingScore } from './ratingScore';

/** One up or down rating per account and level. */
export class RatingService {
	/** Counting and storing the score must not interleave. */
	private readonly withCountLock = createLock();

	constructor(private readonly surreal: Surreal) {}

	async rate(user: SessionUser, level: LevelRow, rating: Rating): Promise<void> {
		if (isOwner(level, user)) {
			throw new RequestError(403, 'You cannot rate your own level.');
		}
		const record = levelRecord(level.id);
		await this.withCountLock(async () => {
			await this.store(record, userRecord(user.id), rating);
			await this.count(record);
		});
	}

	async ratingOf(user: SessionUser, levelId: string): Promise<Rating> {
		const found = await queryFirst<{ rating: Rating }>(
			this.surreal,
			surql`SELECT rating FROM levelRating
				WHERE level = ${levelRecord(levelId)} AND user = ${userRecord(user.id)}`
		);
		if (!found) return 0;
		return found.rating;
	}

	async removeRatingsOf(userId: string): Promise<void> {
		const rated = await queryRows<{ level: RecordId }>(
			this.surreal,
			surql`DELETE levelRating WHERE user = ${userRecord(userId)} RETURN BEFORE`
		);
		for (const { level } of rated) {
			await this.withCountLock(() => this.count(level));
		}
	}

	private async store(level: RecordId, user: RecordId, rating: Rating): Promise<void> {
		await this.surreal.query(surql`DELETE levelRating WHERE level = ${level} AND user = ${user}`);
		if (rating === 0) return;
		await this.surreal.query(surql`CREATE levelRating
			SET level = ${level}, user = ${user}, rating = ${rating}, updatedAt = time::now()`);
	}

	private async count(level: RecordId): Promise<void> {
		const ratings = await queryRows<number>(
			this.surreal,
			surql`SELECT VALUE rating FROM levelRating WHERE level = ${level}`
		);
		const upCount = ratings.filter((rating) => rating === 1).length;
		const downCount = ratings.length - upCount;
		const score = ratingScore(upCount, downCount);
		await retryOnConflict(async () => {
			await this.surreal.query(surql`UPDATE ${level}
				SET upCount = ${upCount}, downCount = ${downCount}, score = ${score}`);
		});
	}
}
