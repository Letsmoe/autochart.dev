/** What somebody chose in the workshop to use in the editor, from `?stage=` or `?pattern=`. */
import type { SessionUser } from '#lib/server/auth/guards.ts';
import type { Queryable } from '#lib/server/db/client.ts';
import {
	canViewPattern,
	findPattern,
	toSharedPattern
} from '#lib/server/patterns/patternRecords.ts';
import { findViewableStage, toSummary } from '#lib/server/stages/stageRecords.ts';
import type { ItemToUse } from '#lib/shared/workshop.ts';

/** Nothing if none was asked for, or the visitor may not see it. */
export async function readItemToUse(
	database: Queryable,
	parameters: URLSearchParams,
	user: SessionUser | undefined
): Promise<ItemToUse | undefined> {
	const stageId = parameters.get('stage');
	if (stageId) {
		const stage = await findViewableStage(database, stageId, user);
		return stage && { kind: 'stage', stage: toSummary(stage) };
	}
	const patternId = parameters.get('pattern');
	if (!patternId) return undefined;
	const pattern = await findPattern(database, patternId);
	if (!pattern || !canViewPattern(pattern, user)) return undefined;
	return { kind: 'pattern', pattern: toSharedPattern(pattern) };
}
