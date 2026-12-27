/** Remembers each player's place once a day, to show who has moved up or down since a week ago. */
import { BoundQuery, surql, type RecordId, type Surreal } from 'surrealdb';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { shownPlayer } from './rankingRecords';

const daysKept = 7;

/** Does nothing if the places of the day, in UTC, are taken already. */
export async function takePlaces(surreal: Surreal, now: Date): Promise<void> {
	const today = new Date(now);
	today.setUTCHours(0, 0, 0, 0);
	const taken = await queryFirst(
		surreal,
		surql`SELECT id FROM rankingPlayer WHERE placeTakenAt >= ${today} LIMIT 1`
	);
	if (taken) return;
	const players = await queryRows<{ id: RecordId; pastPlaces: number[] }>(
		surreal,
		new BoundQuery(`SELECT id, pastPlaces, groove, consentedAt FROM rankingPlayer
			WHERE ${shownPlayer} ORDER BY groove DESC, consentedAt ASC`)
	);
	const entries = players.map(({ id, pastPlaces }, index) => ({
		id,
		pastPlaces: [...pastPlaces, index + 1].slice(-daysKept)
	}));
	await surreal.query(
		surql`BEGIN;
			UPDATE rankingPlayer SET pastPlaces = [] WHERE excluded = true OR groove = 0;
			FOR $entry IN ${entries} {
				UPDATE $entry.id SET pastPlaces = $entry.pastPlaces, placeTakenAt = ${now};
			};
			COMMIT;`
	);
}
