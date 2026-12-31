/** Who made something, as it is shown beside it: their profile in short, and whether the visitor follows them. */
import { BoundQuery, surql } from 'surrealdb';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryRows, type Queryable } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { listable } from '#lib/server/levels/search.ts';
import type { Person } from '#lib/shared/friends.ts';
import { emptyBadge, type Maker } from '#lib/shared/profiles.ts';
import { badgeOf, profileRecord } from './profileRecords';

type MakerRow = Pick<Maker, 'id' | 'name' | 'levelCount' | 'followerCount'>;

interface ProfileRow {
	id: string;
	bio: string;
	pictureHash?: string;
	color: string;
}

const makerFields = `SELECT record::id(id) AS id, name,
	count((SELECT VALUE id FROM level WHERE owner = $parent.id AND ${listable})) AS levelCount,
	count((SELECT VALUE id FROM follow
		WHERE followed = $parent.id AND follower.suspended != true)) AS followerCount
	FROM `;

async function followedAmong(
	database: Queryable,
	ids: string[],
	viewer: SessionUser | undefined
): Promise<string[]> {
	if (!viewer) return [];
	return queryRows<string>(
		database,
		surql`SELECT VALUE record::id(followed) FROM follow
			WHERE follower = ${userRecord(viewer.id)} AND followed IN ${ids.map(userRecord)}`
	);
}

/** By their ids. Suspended accounts are left out. */
export async function readMakers(
	database: Queryable,
	userIds: string[],
	viewer: SessionUser | undefined
): Promise<Record<string, Maker>> {
	const ids = [...new Set(userIds)];
	if (ids.length === 0) return {};
	const [makers, profiles, followed] = await Promise.all([
		queryRows<MakerRow>(
			database,
			new BoundQuery(makerFields).append(surql`${ids.map(userRecord)} WHERE suspended != true`)
		),
		queryRows<ProfileRow>(
			database,
			surql`SELECT record::id(id) AS id, bio, pictureHash, color FROM ${ids.map(profileRecord)}`
		),
		followedAmong(database, ids, viewer)
	]);
	const chosen = new Map(profiles.map((profile) => [profile.id, profile]));
	const entries = makers.map((maker): [string, Maker] => {
		const profile = chosen.get(maker.id) || { bio: '', color: '' };
		const isFollowed = followed.includes(maker.id);
		return [maker.id, { ...maker, bio: profile.bio, badge: badgeOf(profile), isFollowed }];
	});
	return Object.fromEntries(entries);
}

/** Of a suspended account only the name. */
export async function readMaker(
	database: Queryable,
	{ id, name }: Person,
	viewer: SessionUser | undefined
): Promise<Maker> {
	const makers = await readMakers(database, [id], viewer);
	const nameOnly = { id, name, badge: emptyBadge, bio: '', levelCount: 0 };
	return makers[id] || { ...nameOnly, followerCount: 0, isFollowed: false };
}
