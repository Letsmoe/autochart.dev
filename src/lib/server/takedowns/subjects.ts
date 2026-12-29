/** What a notice can be about: a level, an unfinished one that others may watch, a saber, or a shape for light shows. */
import { surql, type RecordId } from 'surrealdb';
import { queryRows, type Queryable } from '#lib/server/db/client.ts';
import { findLevel, isAccessible, levelRecord } from '#lib/server/levels/levelRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { findSaber, isSaberAccessible, saberRecord } from '#lib/server/sabers/saberRecords.ts';
import {
	findOpenLevel,
	isWatchable,
	openLevelRecord
} from '#lib/server/sharing/openLevelRecords.ts';
import type { ModelKind } from '#lib/shared/sabers.ts';
import type { Notice, SubjectKind } from './types';

export interface SubjectReference {
	kind: SubjectKind;
	id: string;
}

/** The fields of a notice that say what it is about. */
export type SubjectFields = Pick<
	Notice,
	'subjectKind' | 'levelId' | 'levelTitle' | 'uploaderId' | 'songHashes' | 'modelHash'
>;

type Concerned = Pick<Notice, 'subjectKind' | 'levelId'>;

export function subjectOf({ subjectKind, levelId }: Concerned): SubjectReference {
	return { kind: subjectKind || 'level', id: levelId };
}

export function subjectRecord(notice: Concerned): RecordId {
	const { kind, id } = subjectOf(notice);
	if (kind === 'level') return levelRecord(id);
	if (kind === 'openLevel') return openLevelRecord(id);
	return saberRecord(id);
}

export async function subjectExists(database: Queryable, notice: Concerned): Promise<boolean> {
	const { kind, id } = subjectOf(notice);
	if (kind === 'level') return (await findLevel(database, id)) !== undefined;
	if (kind === 'openLevel') return (await findOpenLevel(database, id)) !== undefined;
	return (await findSaber(database, id)) !== undefined;
}

async function reportedLevel(database: Queryable, id: string): Promise<SubjectFields> {
	const level = await findLevel(database, id);
	if (!level || (!isAccessible(level) && !level.takenDown)) {
		throw new RequestError(404, 'There is no published level at that address.');
	}
	const songHashes = await queryRows<string>(
		database,
		surql`SELECT VALUE songHash FROM levelVersion WHERE level = ${levelRecord(level.id)}`
	);
	return {
		subjectKind: 'level',
		levelId: level.id,
		levelTitle: level.title,
		uploaderId: level.ownerId,
		songHashes: [...new Set(songHashes)]
	};
}

async function reportedOpenLevel(database: Queryable, id: string): Promise<SubjectFields> {
	const level = await findOpenLevel(database, id);
	if (!level || (!isWatchable(level) && !level.takenDown)) {
		throw new RequestError(404, 'There is no unfinished level to watch at that address.');
	}
	const songHashes = [level.songHash, level.currentSongHash].filter((hash) => hash !== undefined);
	return {
		subjectKind: 'openLevel',
		levelId: level.id,
		levelTitle: level.title,
		uploaderId: level.ownerId,
		songHashes: [...new Set(songHashes)]
	};
}

async function reportedSaber(
	database: Queryable,
	id: string,
	kind: ModelKind
): Promise<SubjectFields> {
	const saber = await findSaber(database, id);
	if (saber?.kind !== kind || (!isSaberAccessible(saber) && !saber.takenDown)) {
		throw new RequestError(404, `There is no published ${kind} at that address.`);
	}
	return {
		subjectKind: kind,
		levelId: saber.id,
		levelTitle: saber.title,
		uploaderId: saber.ownerId,
		songHashes: [],
		modelHash: saber.modelHash
	};
}

/** Throws RequestError unless it is published, or taken down by another notice. */
export function reportedSubject(
	database: Queryable,
	{ kind, id }: SubjectReference
): Promise<SubjectFields> {
	if (kind === 'level') return reportedLevel(database, id);
	if (kind === 'openLevel') return reportedOpenLevel(database, id);
	return reportedSaber(database, id, kind);
}
