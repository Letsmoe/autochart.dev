/** Profiles as the server reads them. An account without a record has chosen nothing. */
import { RecordId, surql } from 'surrealdb';
import { queryFirst, queryRows, type Queryable } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { emptyBadge, type ProfileBadge } from '#lib/shared/profiles.ts';

export interface ProfileRow {
	bio: string;
	pictureHash?: string;
	color: string;
	stage: string;
	favouriteLevelId?: string;
	saberSource?: 'own' | 'published';
	saberId?: string;
	featuredOptOut: boolean;
	featuredHidden: boolean;
}

const nothingChosen: ProfileRow = {
	bio: '',
	color: '',
	stage: '',
	featuredOptOut: false,
	featuredHidden: false
};

export function profileRecord(userId: string): RecordId {
	return new RecordId('profile', userId);
}

export async function findProfile(database: Queryable, userId: string): Promise<ProfileRow> {
	const found = await queryFirst<ProfileRow>(
		database,
		surql`SELECT bio, pictureHash, color, stage, saberSource, saberId, featuredOptOut,
			featuredHidden,
			IF favouriteLevel != NONE { record::id(favouriteLevel) } AS favouriteLevelId
			FROM ${profileRecord(userId)}`
	);
	return found || nothingChosen;
}

export function pictureAddressOf(pictureHash: string | undefined): string {
	if (!pictureHash) return '';
	return `/api/files/${pictureHash}.webp`;
}

export function badgeOf(profile: { pictureHash?: string; color: string }): ProfileBadge {
	return { pictureAddress: pictureAddressOf(profile.pictureHash), color: profile.color };
}

/** The badges of the accounts that have a profile. Suspended accounts show none. */
export async function readBadges(
	database: Queryable,
	userIds: string[]
): Promise<Map<string, ProfileBadge>> {
	const records = [...new Set(userIds)].map(profileRecord);
	const rows = await queryRows<{ id: string; pictureHash?: string; color: string }>(
		database,
		surql`SELECT record::id(id) AS id, pictureHash, color FROM ${records}
			WHERE owner.suspended != true`
	);
	return new Map(rows.map((row) => [row.id, badgeOf(row)]));
}

export async function readBadge(database: Queryable, userId: string): Promise<ProfileBadge> {
	const badges = await readBadges(database, [userId]);
	return badges.get(userId) || emptyBadge;
}

/** Whether anyone may load the picture: it is on the profile of an account that is not suspended. */
export async function isPublishedPicture(
	database: Queryable,
	pictureHash: string
): Promise<boolean> {
	const found = await queryFirst(
		database,
		surql`SELECT id FROM profile WHERE pictureHash = ${pictureHash}
			AND owner.suspended != true LIMIT 1`
	);
	return found !== undefined;
}

/** Changes some fields of a profile and makes the record if there is none. */
export async function changeProfile(
	database: Queryable,
	userId: string,
	changes: Record<string, unknown>
): Promise<void> {
	const content = { ...changes, owner: userRecord(userId) };
	await database.query(surql`UPSERT ${profileRecord(userId)} MERGE ${content}`);
}
