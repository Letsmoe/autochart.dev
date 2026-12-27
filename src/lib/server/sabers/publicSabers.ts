import type { Queryable } from '#lib/server/db/client.ts';
import type { ModelKind } from '#lib/shared/sabers.ts';
import { findSaber, isSaberAccessible, type SaberRow } from './saberRecords';
import { parseSaberSearch, searchSabers } from './saberSearch';

/** What the mod reads of a saber or a shape. Fields may be added, but none changed or removed. */
export interface PublicSaber {
	id: string;
	title: string;
	description: string;
	maker: string;
	downloads: number;
	/** ISO 8601 */
	publishedAt: string;
	/** In the format of docs/sabers.md. Its content never changes under this address. */
	modelUrl: string;
	modelBytes: number;
	modelSha256: string;
}

function toPublicSaber(saber: SaberRow, origin: string): PublicSaber {
	return {
		id: saber.id,
		title: saber.title,
		description: saber.description,
		maker: saber.ownerName,
		downloads: saber.downloadCount,
		// An unlisted saber was never published to the lists, so its creation counts
		publishedAt: new Date(String(saber.publishedAt || saber.createdAt)).toISOString(),
		modelUrl: `${origin}/api/files/${saber.modelHash}.${saber.kind}`,
		modelBytes: saber.modelSize,
		modelSha256: saber.modelHash
	};
}

export async function listPublicSabers(
	database: Queryable,
	parameters: URLSearchParams,
	origin: string,
	kind: ModelKind = 'saber'
): Promise<{ sabers: PublicSaber[]; hasMore: boolean }> {
	const { sabers, hasMore } = await searchSabers(database, parseSaberSearch(parameters), kind);
	return { sabers: sabers.map((saber) => toPublicSaber(saber, origin)), hasMore };
}

export async function findPublicSaber(
	database: Queryable,
	id: string,
	origin: string,
	kind: ModelKind = 'saber'
): Promise<PublicSaber | undefined> {
	const saber = await findSaber(database, id);
	if (saber?.kind !== kind || !isSaberAccessible(saber)) return undefined;
	return toPublicSaber(saber, origin);
}
