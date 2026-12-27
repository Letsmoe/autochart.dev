/**
 * Deletes what the privacy notice says is only kept for a time. Copyright notices have rules of their own,
 * see `takedowns/retention.ts`.
 */
import { surql, type Surreal } from 'surrealdb';
import { attemptLimit } from './takedowns/outbox';
import { addDays, addYears } from './takedowns/time';

/** How long attempts from a network address are counted; longer than any limit looks back. */
const counterDays = 1;
const deliveredDays = 30;

/** NONE sorts before every date, so it has to be ruled out. */
export async function removeOldRecords(
	surreal: Surreal,
	now: Date,
	recordYears: number
): Promise<void> {
	const oldestRecord = addYears(now, -recordYears);
	const oldestCounter = addDays(now, -counterDays).getTime();
	const oldestDelivery = addDays(now, -deliveredDays);
	const deletions = [
		surql`DELETE session WHERE expiresAt <= ${now}`,
		surql`DELETE verification WHERE expiresAt <= ${now}`,
		surql`DELETE headsetLink WHERE expiresAt <= ${now}`,
		surql`DELETE rateLimit WHERE lastRequest <= ${oldestCounter}`,
		surql`DELETE outbox WHERE createdAt <= ${oldestDelivery}
			AND (doneAt != NONE OR attempts >= ${attemptLimit})`,
		surql`DELETE report WHERE resolvedAt != NONE AND resolvedAt <= ${oldestRecord}`,
		surql`DELETE saberReport WHERE resolvedAt != NONE AND resolvedAt <= ${oldestRecord}`,
		surql`DELETE profileReport WHERE resolvedAt != NONE AND resolvedAt <= ${oldestRecord}`,
		surql`DELETE strike WHERE createdAt <= ${oldestRecord}`,
		surql`DELETE moderationLog WHERE createdAt <= ${oldestRecord}`
	];
	for (const deletion of deletions) {
		await surreal.query(deletion);
	}
}
