/**
 * The players of the start page, picked from the ratings of the past week for their public levels. Each
 * rater counts once for a player, however many of their levels they rated.
 */
import { BoundQuery, surql, type Surreal } from 'surrealdb';
import { queryRows } from '#lib/server/db/client.ts';
import { ratingScore } from '#lib/server/levels/ratingScore.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { listable } from '#lib/server/levels/search.ts';
import type { FeaturedPlayer } from '#lib/shared/profiles.ts';
import { badgeOf, profileRecord } from './profileRecords';

export const featuredRules = {
	days: 7,
	fewestRaters: 3,
	shown: 3,
	/** More than are shown, to make up for those who drop out before the ranking is worked out again. */
	candidates: 12,
	cacheMilliseconds: 5 * 60_000
};

const dayMilliseconds = 86_400_000;

export interface OwnerRating {
	ownerId: string;
	raterId: string;
	rating: number;
}

/** What each rater thinks of each player: the side most of their ratings are on. */
function verdictsByOwner(ratings: OwnerRating[]): Map<string, Map<string, number>> {
	const owners = new Map<string, Map<string, number>>();
	for (const { ownerId, raterId, rating } of ratings) {
		const raters = owners.get(ownerId) || new Map<string, number>();
		raters.set(raterId, (raters.get(raterId) || 0) + rating);
		owners.set(ownerId, raters);
	}
	return owners;
}

function standingOf(ownerId: string, raters: Map<string, number>) {
	const verdicts = [...raters.values()];
	const upCount = verdicts.filter((verdict) => verdict > 0).length;
	const downCount = verdicts.filter((verdict) => verdict < 0).length;
	return { ownerId, upCount, downCount, score: ratingScore(upCount, downCount) };
}

/** The ids of those with enough raters and more friends than not, the best first. */
export function rankOwners(ratings: OwnerRating[]): string[] {
	return [...verdictsByOwner(ratings)]
		.map(([ownerId, raters]) => standingOf(ownerId, raters))
		.filter(({ upCount, downCount }) => upCount + downCount >= featuredRules.fewestRaters)
		.filter(({ upCount, downCount }) => upCount > downCount)
		.sort(
			(first, second) => second.score - first.score || first.ownerId.localeCompare(second.ownerId)
		)
		.map(({ ownerId }) => ownerId);
}

interface PlayerRow {
	id: string;
	name: string;
}

interface ProfileFlags {
	id: string;
	pictureHash?: string;
	color: string;
	featuredOptOut: boolean;
	featuredHidden: boolean;
}

export class FeaturedPlayers {
	private ranking: { ownerIds: string[]; expiresAt: number } | undefined;

	constructor(
		private readonly surreal: Surreal,
		private readonly clock: () => Date
	) {}

	/** Who opted out, was hidden or suspended is left out at once; the ranking is kept for some minutes. */
	async list(): Promise<FeaturedPlayer[]> {
		const ownerIds = await this.rankedOwners();
		if (ownerIds.length === 0) return [];
		const players = await this.shownPlayers(ownerIds);
		return players.slice(0, featuredRules.shown);
	}

	private async rankedOwners(): Promise<string[]> {
		const now = this.clock().getTime();
		if (this.ranking && this.ranking.expiresAt > now) return this.ranking.ownerIds;
		const ratings = await this.recentRatings(new Date(now - featuredRules.days * dayMilliseconds));
		const ownerIds = rankOwners(ratings).slice(0, featuredRules.candidates);
		this.ranking = { ownerIds, expiresAt: now + featuredRules.cacheMilliseconds };
		return ownerIds;
	}

	private recentRatings(since: Date): Promise<OwnerRating[]> {
		const query = surql`SELECT record::id(user) AS raterId, record::id(level.owner) AS ownerId, rating
			FROM levelRating WHERE updatedAt > ${since} AND user.suspended != true AND level.id IN
			(SELECT VALUE id FROM level WHERE `;
		return queryRows<OwnerRating>(this.surreal, query.append(new BoundQuery(`${listable})`)));
	}

	private async shownPlayers(ownerIds: string[]): Promise<FeaturedPlayer[]> {
		const users = await queryRows<PlayerRow>(
			this.surreal,
			surql`SELECT record::id(id) AS id, name FROM ${ownerIds.map(userRecord)}
				WHERE suspended != true`
		);
		const profiles = await queryRows<ProfileFlags>(
			this.surreal,
			surql`SELECT record::id(id) AS id, pictureHash, color, featuredOptOut, featuredHidden
				FROM ${ownerIds.map(profileRecord)}`
		);
		return ownerIds.flatMap((ownerId) => {
			const user = users.find((row) => row.id === ownerId);
			const profile = profiles.find((row) => row.id === ownerId);
			if (!user || profile?.featuredOptOut || profile?.featuredHidden) return [];
			return [{ ...user, ...badgeOf(profile || { color: '' }) }];
		});
	}
}
