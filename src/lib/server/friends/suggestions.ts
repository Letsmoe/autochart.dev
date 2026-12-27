/** People somebody may want as friends, each with the reason. Uses only what the site knows anyway. */
import { surql, type RecordId, type Surreal } from 'surrealdb';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { playerRecord } from '#lib/server/rankings/rankingRecords.ts';
import type { Person, Suggestion } from '#lib/shared/friends.ts';
import { blockedRecords, friendRecords } from './friendRecords';

interface Shared {
	user: RecordId;
	total: number;
}

interface Candidate {
	weight: number;
	/** The strongest one is shown. */
	reason: string;
	reasonWeight: number;
}

const suggestionsShown = 6;
const candidatesRead = 100;
const recordsCompared = 200;
/** One level in common is chance, and would tell what somebody has liked. */
const fewestInCommon = 2;
const similarGroove = 0.15;

function commonFriendsReason(total: number): string {
	if (total === 1) return 'A friend of a friend';
	return `You have ${total} friends in common`;
}

export class Suggestions {
	constructor(private readonly surreal: Surreal) {}

	async isShown(userId: string): Promise<boolean> {
		const optOut = await queryFirst(
			this.surreal,
			surql`SELECT id FROM suggestionOptOut WHERE user = ${userRecord(userId)}`
		);
		return optOut === undefined;
	}

	async setShown(userId: string, isShown: boolean): Promise<void> {
		const user = userRecord(userId);
		await this.surreal.query(surql`DELETE suggestionOptOut WHERE user = ${user}`);
		if (isShown) return;
		await this.surreal.query(surql`CREATE suggestionOptOut CONTENT ${{ user }}`);
	}

	async suggest(userId: string): Promise<Suggestion[]> {
		const candidates = new Map<string, Candidate>();
		const friends = await friendRecords(this.surreal, userId);
		this.add(candidates, await this.friendsOfFriends(friends), 3, commonFriendsReason);
		this.add(
			candidates,
			await this.sharedLikes(userId),
			2,
			(total) => `You both like ${total} of the same levels`
		);
		this.add(
			candidates,
			await this.sharedPlays(userId),
			1,
			(total) => `You both play ${total} of the same levels`
		);
		this.add(candidates, await this.similarPlayers(userId), 2, () => 'Similar level of play');
		const known = [userRecord(userId), ...friends, ...(await this.unwanted(userId))];
		for (const record of known) candidates.delete(idOf(record));
		return this.named(candidates);
	}

	private add(
		candidates: Map<string, Candidate>,
		shared: Shared[],
		weight: number,
		reasonFor: (total: number) => string
	): void {
		for (const { user, total } of shared) {
			const id = idOf(user);
			const added = weight * Math.sqrt(total);
			const known = candidates.get(id) || { weight: 0, reason: '', reasonWeight: 0 };
			known.weight += added;
			if (added > known.reasonWeight) {
				known.reason = reasonFor(total);
				known.reasonWeight = added;
			}
			candidates.set(id, known);
		}
	}

	private async friendsOfFriends(friends: RecordId[]): Promise<Shared[]> {
		if (friends.length === 0) return [];
		const asked = await queryRows<RecordId>(
			this.surreal,
			surql`SELECT VALUE addressee FROM friendship
				WHERE requester IN ${friends} AND state = 'friends' LIMIT ${recordsCompared}`
		);
		const answered = await queryRows<RecordId>(
			this.surreal,
			surql`SELECT VALUE requester FROM friendship
				WHERE addressee IN ${friends} AND state = 'friends' LIMIT ${recordsCompared}`
		);
		const totals = new Map<string, Shared>();
		for (const user of [...asked, ...answered]) {
			const shared = totals.get(idOf(user)) || { user, total: 0 };
			shared.total++;
			totals.set(idOf(user), shared);
		}
		return [...totals.values()];
	}

	private async sharedLikes(userId: string): Promise<Shared[]> {
		const levels = await queryRows<RecordId>(
			this.surreal,
			surql`SELECT VALUE level FROM levelRating
				WHERE user = ${userRecord(userId)} AND rating = 1 LIMIT ${recordsCompared}`
		);
		return queryRows<Shared>(
			this.surreal,
			surql`SELECT * FROM (SELECT user, count() AS total FROM levelRating
				WHERE level IN ${levels} AND rating = 1 GROUP BY user)
				WHERE total >= ${fewestInCommon} ORDER BY total DESC LIMIT ${candidatesRead}`
		);
	}

	/** Only players on leaderboards, where everybody can see what they play. */
	private async sharedPlays(userId: string): Promise<Shared[]> {
		const charts = await queryRows<RecordId>(
			this.surreal,
			surql`SELECT VALUE chart FROM play
				WHERE user = ${userRecord(userId)} AND isBest = true LIMIT ${recordsCompared}`
		);
		return queryRows<Shared>(
			this.surreal,
			surql`SELECT * FROM (SELECT user, count() AS total FROM play
				WHERE chart IN ${charts} AND isBest = true GROUP BY user)
				WHERE total >= ${fewestInCommon} ORDER BY total DESC LIMIT ${candidatesRead}`
		);
	}

	private async similarPlayers(userId: string): Promise<Shared[]> {
		const own = await queryFirst<{ groove: number }>(
			this.surreal,
			surql`SELECT groove FROM ${playerRecord(userId)} WHERE excluded = false AND groove > 0`
		);
		if (!own) return [];
		return queryRows<Shared>(
			this.surreal,
			surql`SELECT user, 1 AS total FROM rankingPlayer WHERE excluded = false
				AND groove >= ${own.groove * (1 - similarGroove)}
				AND groove <= ${own.groove * (1 + similarGroove)} LIMIT ${candidatesRead}`
		);
	}

	/** Blocked ones, and everybody with a request in either direction, whatever became of it. */
	private async unwanted(userId: string): Promise<RecordId[]> {
		const user = userRecord(userId);
		const asked = await queryRows<RecordId>(
			this.surreal,
			surql`SELECT VALUE addressee FROM friendship WHERE requester = ${user}`
		);
		const askedBy = await queryRows<RecordId>(
			this.surreal,
			surql`SELECT VALUE requester FROM friendship WHERE addressee = ${user}`
		);
		return [...asked, ...askedBy, ...(await blockedRecords(this.surreal, userId))];
	}

	private async named(candidates: Map<string, Candidate>): Promise<Suggestion[]> {
		if (candidates.size === 0) return [];
		const people = await queryRows<Person>(
			this.surreal,
			surql`SELECT record::id(id) AS id, name FROM ${[...candidates.keys()].map(userRecord)}
				WHERE suspended != true AND id NOT IN (SELECT VALUE user FROM suggestionOptOut)`
		);
		const weightOf = ({ id }: Person) => Number(candidates.get(id)?.weight);
		return people
			.sort((first, second) => weightOf(second) - weightOf(first))
			.slice(0, suggestionsShown)
			.map((person) => ({ ...person, reason: String(candidates.get(person.id)?.reason) }));
	}
}
