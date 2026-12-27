/**
 * Sabers as the server reads them, who may see them, and what of them goes to visitors. Shapes for light shows
 * are records of the same table with another kind, and everything here is about them as well.
 */
import { BoundQuery, RecordId, surql } from 'surrealdb';
import { may, type SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows, type Queryable } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import type { ModerationState, Visibility } from '#lib/shared/catalogue.ts';
import { concernsThemselves } from '#lib/shared/permissions.ts';
import type { ModelKind, SaberCard } from '#lib/shared/sabers.ts';

export interface SaberRow {
	id: string;
	kind: ModelKind;
	ownerId: string;
	ownerName: string;
	ownerSuspended: boolean;
	title: string;
	description: string;
	visibility: Visibility;
	moderation: ModerationState;
	takenDown: boolean;
	filesPurged: boolean;
	modelHash: string;
	modelSize: number;
	triangles: number;
	downloadCount: number;
	createdAt: unknown;
	publishedAt?: unknown;
}

const saberId = /^[a-z0-9]{8,40}$/;

const accessible = `moderation = 'visible' AND visibility != 'draft' AND takenDown = false
	AND filesPurged = false AND owner.suspended != true`;

/** SurrealQL condition for the sabers or shapes that lists may show. */
export function listable(kind: ModelKind): BoundQuery {
	return surql`kind = ${kind} AND visibility = 'public' AND `.append(new BoundQuery(accessible));
}

export function saberRecord(id: string): RecordId {
	return new RecordId('saber', id);
}

export function selectSabers(): BoundQuery {
	return surql`SELECT *, record::id(id) AS id, record::id(owner) AS ownerId,
		owner.name AS ownerName, owner.suspended = true AS ownerSuspended FROM saber`;
}

/** Finds a saber or shape in any state; the caller decides who may see it. */
export async function findSaber(database: Queryable, id: string): Promise<SaberRow | undefined> {
	if (!saberId.test(id)) return undefined;
	const query = selectSabers().append(surql` WHERE id = ${saberRecord(id)}`);
	return queryFirst<SaberRow>(database, query);
}

export function isSaberOwner(saber: SaberRow, user: SessionUser | undefined): boolean {
	return user !== undefined && saber.ownerId === user.id;
}

/** Whether anyone with the address may see it. */
export function isSaberAccessible(saber: SaberRow): boolean {
	if (saber.takenDown || saber.filesPurged || saber.ownerSuspended) return false;
	return saber.moderation === 'visible' && saber.visibility !== 'draft';
}

/** A moderator's rights do not open their own removed or taken down sabers. */
function seesAsStaff(saber: SaberRow, user: SessionUser | undefined): boolean {
	return may(user, 'models') && !concernsThemselves(user, saber.ownerId);
}

/** Drafts and hidden sabers are the owner's; removed and taken down ones are left to staff. */
export function canViewSaber(saber: SaberRow, user: SessionUser | undefined): boolean {
	if (seesAsStaff(saber, user) || isSaberAccessible(saber)) return true;
	if (saber.takenDown || saber.moderation === 'removed' || saber.ownerSuspended) return false;
	return isSaberOwner(saber, user);
}

/** The accessible sabers that consist of this file. */
export async function sabersPublishing(database: Queryable, modelHash: string): Promise<string[]> {
	const query = surql`SELECT VALUE record::id(id) FROM saber WHERE modelHash = ${modelHash}`;
	return queryRows<string>(database, query.append(new BoundQuery(` AND ${accessible}`)));
}

export function toSaberCard(saber: SaberRow): SaberCard {
	return {
		id: saber.id,
		kind: saber.kind,
		title: saber.title,
		description: saber.description,
		ownerId: saber.ownerId,
		ownerName: saber.ownerName,
		visibility: saber.visibility,
		moderation: saber.moderation,
		takenDown: saber.takenDown,
		triangles: saber.triangles,
		downloadCount: saber.downloadCount
	};
}

/** What of an account's sabers or shapes everyone may see in lists, newest first. */
export async function listListedSabersOf(
	database: Queryable,
	ownerId: string,
	kind: ModelKind
): Promise<SaberCard[]> {
	const query = selectSabers()
		.append(new BoundQuery(' WHERE '))
		.append(listable(kind))
		.append(surql` AND owner = ${userRecord(ownerId)} ORDER BY publishedAt DESC`);
	const sabers = await queryRows<SaberRow>(database, query);
	return sabers.map(toSaberCard);
}

/** All of an account's sabers or shapes in any state, newest first. */
export async function listSabersOfOwner(
	database: Queryable,
	ownerId: string,
	kind: ModelKind
): Promise<SaberCard[]> {
	const query = selectSabers().append(
		surql` WHERE owner = ${userRecord(ownerId)} AND kind = ${kind} ORDER BY createdAt DESC`
	);
	const sabers = await queryRows<SaberRow>(database, query);
	return sabers.map(toSaberCard);
}
