/** Stages as the server reads them, who may see them, and what of them goes to visitors. */
import { BoundQuery, RecordId, surql } from 'surrealdb';
import { may, type SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows, type Queryable } from '#lib/server/db/client.ts';
import { blockedRecords } from '#lib/server/friends/friendRecords.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import type { ModerationState } from '#lib/shared/catalogue.ts';
import type { StagePage, StageSummary } from '#lib/shared/stages.ts';

export interface StageRow {
	id: string;
	ownerId: string;
	ownerName: string;
	ownerSuspended: boolean;
	name: string;
	environmentName: string;
	content: string;
	contentHash: string;
	isPublic: boolean;
	moderation: ModerationState;
}

export const stagePageSize = 12;
const lastPage = 500;
const stageId = /^[a-z0-9]{8,40}$/;

/** SurrealQL condition for those that lists may show. */
export const listableStages = `isPublic = true AND moderation = 'visible' AND owner.suspended != true`;

export function stageRecord(id: string): RecordId {
	return new RecordId('stage', id);
}

export function stagePictureRecord(id: string): RecordId {
	return new RecordId('stagePicture', id);
}

export function selectStages(): BoundQuery {
	return surql`SELECT *, record::id(id) AS id, record::id(owner) AS ownerId,
		owner.name AS ownerName, owner.suspended = true AS ownerSuspended FROM stage`;
}

/** Finds a stage in any state; the caller decides who may see it. */
export async function findStage(database: Queryable, id: string): Promise<StageRow | undefined> {
	if (!stageId.test(id)) return undefined;
	const query = selectStages().append(surql` WHERE id = ${stageRecord(id)}`);
	return queryFirst<StageRow>(database, query);
}

export function isStageAccessible(stage: StageRow): boolean {
	if (!stage.isPublic || stage.ownerSuspended) return false;
	return stage.moderation === 'visible';
}

async function isBlockedFrom(
	database: Queryable,
	user: SessionUser | undefined,
	ownerId: string
): Promise<boolean> {
	if (!user) return false;
	const blocked = await blockedRecords(database, user.id);
	return blocked.some((record) => String(record) === String(userRecord(ownerId)));
}

/**
 * The stage, if the visitor may see it: a shared one is everyone's but those in a block with its maker, any
 * is its owner's and the staff's.
 */
export async function findViewableStage(
	database: Queryable,
	id: string,
	user: SessionUser | undefined
): Promise<StageRow | undefined> {
	const stage = await findStage(database, id);
	if (!stage) return undefined;
	if (may(user, 'models') || user?.id === stage.ownerId) return stage;
	if (!isStageAccessible(stage)) return undefined;
	if (await isBlockedFrom(database, user, stage.ownerId)) return undefined;
	return stage;
}

export function toSummary(stage: StageRow): StageSummary {
	const { id, name, environmentName, isPublic, moderation, ownerId, ownerName } = stage;
	const pictureAddress = `/api/stages/${id}/picture`;
	return {
		id,
		name,
		environmentName,
		isPublic,
		moderation,
		ownerId,
		ownerName,
		pictureAddress
	};
}

/** All of an account's stages, newest first. */
export async function listStagesOf(database: Queryable, ownerId: string): Promise<StageSummary[]> {
	const query = selectStages().append(
		surql` WHERE owner = ${userRecord(ownerId)} ORDER BY createdAt DESC`
	);
	const rows = await queryRows<StageRow>(database, query);
	return rows.map(toSummary);
}

/** From the parameters `query` and `page`, which count from 0. The newest come first. */
export async function searchStages(
	database: Queryable,
	parameters: URLSearchParams,
	user: SessionUser | undefined
): Promise<StagePage> {
	const text = (parameters.get('query') || '').trim().slice(0, 200);
	const page = Math.min(lastPage, Math.max(0, Math.floor(Number(parameters.get('page')) || 0)));
	const query = selectStages().append(new BoundQuery(` WHERE ${listableStages}`));
	if (text) query.append(surql` AND searchText @@ ${text}`);
	if (user) query.append(surql` AND owner NOT IN ${await blockedRecords(database, user.id)}`);
	query
		.append(new BoundQuery(' ORDER BY publishedAt DESC'))
		.append(surql` LIMIT ${stagePageSize + 1} START ${page * stagePageSize}`);
	const rows = await queryRows<StageRow>(database, query);
	const stages = rows.slice(0, stagePageSize).map(toSummary);
	return { stages, hasMore: rows.length > stagePageSize };
}

export async function readPicture(
	database: Queryable,
	id: string
): Promise<Uint8Array | undefined> {
	const found = await queryFirst<{ image: ArrayBuffer | Uint8Array }>(
		database,
		surql`SELECT image FROM ${stagePictureRecord(id)}`
	);
	if (!found) return undefined;
	return new Uint8Array(found.image);
}
