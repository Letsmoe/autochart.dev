/** What the maker of a taken down level still gets of it, to go on editing. */
import type { Surreal } from 'surrealdb';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { BlobStorage } from '#lib/server/storage/blobStorage.ts';
import { canEditCharts, canView } from './access';
import { chartsOnly } from './levelArchive';
import { findLevel } from './levelRecords';

/** Undefined for everybody else, and for levels that can be had as a whole. */
export async function findOwnCharts(
	surreal: Surreal,
	storage: BlobStorage,
	user: SessionUser | undefined,
	levelId: string
): Promise<Uint8Array | undefined> {
	const level = await findLevel(surreal, levelId);
	if (!level || canView(level, user) || !canEditCharts(level, user)) return undefined;
	const archive = await storage.get(level.archiveHash);
	if (!archive) {
		throw new RequestError(410, 'The files of this level were deleted after a copyright notice.');
	}
	return chartsOnly(archive);
}
