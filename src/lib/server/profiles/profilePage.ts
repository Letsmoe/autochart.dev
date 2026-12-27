/** What the profile's page and the page for editing it show. */
import { surql } from 'surrealdb';
import { queryFirst, type Queryable } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import type { SaberChoice } from '#lib/elements/levelData.ts';
import { publicLevel, shownSaber } from './profileChoices';
import { badgeOf, findProfile, type ProfileRow } from './profileRecords';

/** Nothing for an account that does not exist or is suspended. */
export async function findPlayer(
	database: Queryable,
	userId: string
): Promise<{ id: string; name: string } | undefined> {
	const user = await queryFirst<{ name: string; suspended: boolean }>(
		database,
		surql`SELECT name, suspended FROM ${userRecord(userId)}`
	);
	if (!user || user.suspended) return undefined;
	return { id: userId, name: user.name };
}

function saberChoiceOf({ saberSource, saberId }: ProfileRow): SaberChoice | undefined {
	if (!saberSource || !saberId) return undefined;
	return { source: saberSource, id: saberId };
}

/** Choices that others may not see any more are left out. */
export async function shownProfile(database: Queryable, userId: string) {
	const profile = await findProfile(database, userId);
	return {
		badge: badgeOf(profile),
		bio: profile.bio,
		stage: profile.stage,
		favourite: await publicLevel(database, profile.favouriteLevelId),
		saber: await shownSaber(database, userId, saberChoiceOf(profile)),
		featuredOptOut: profile.featuredOptOut
	};
}
