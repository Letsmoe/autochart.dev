import { BoundQuery, surql } from 'surrealdb';
import { queryRows, type Queryable } from '#lib/server/db/client.ts';
import { songLicences } from '#lib/shared/songLicences.ts';
import { findLevel, isAccessible, levelRecord, selectLevels, type LevelRow } from './levelRecords';
import { recommendationField, recommendedFirst } from './recommendation';
import { matchingLevels, parseSearchFilters, type SearchFilters } from './search';

/** The shape the mod reads. Fields may be added, but none changed or removed. */
export interface PublicLevel {
	id: string;
	version: number;
	title: string;
	songName: string;
	songAuthorName: string;
	/** Of a public licence, such as `CC BY 4.0`, with the address of its text; both may be empty. */
	songLicence: string;
	songLicenceUrl: string;
	/** Where the song is from; may be empty. */
	songSourceUrl: string;
	mapper: string;
	/** Made by AutoChart, with less than a tenth of it edited by hand. */
	aiGenerated: boolean;
	durationSeconds: number;
	difficulties: {
		characteristic: string;
		name: string;
		notes: number;
		notesPerSecond: number;
	}[];
	upvotes: number;
	downvotes: number;
	downloads: number;
	/** ISO 8601 */
	publishedAt: string;
	/** A small square JPEG; empty for a level without a cover. */
	coverUrl: string;
	/** A zip of the level with its song, whose content never changes under this address. */
	archiveUrl: string;
	archiveBytes: number;
	archiveSha256: string;
}

const pageSize = 20;
const lastPage = 500;

const orders = {
	new: 'publishedAt DESC',
	rating: 'score DESC, downloadCount DESC, publishedAt DESC',
	downloads: 'downloadCount DESC, publishedAt DESC',
	recommended: recommendedFirst
};

function coverUrlOf(level: LevelRow, origin: string): string {
	if (!level.coverHash) return '';
	return `${origin}/api/files/${level.coverHash}.jpg`;
}

export function toPublicLevel(level: LevelRow, origin: string): PublicLevel {
	return {
		id: level.id,
		version: level.versionNumber,
		title: level.title,
		songName: level.songName,
		songAuthorName: level.songAuthorName,
		songLicence: songLicences[level.songLicence].name,
		songLicenceUrl: songLicences[level.songLicence].address,
		songSourceUrl: level.songSource,
		mapper: level.levelAuthorName || level.ownerName,
		aiGenerated: level.aiGenerated,
		durationSeconds: level.durationSeconds,
		difficulties: level.difficulties.map((difficulty) => ({
			characteristic: difficulty.characteristic,
			name: difficulty.name,
			notes: difficulty.notes,
			notesPerSecond: difficulty.notesPerSecond
		})),
		upvotes: level.upCount,
		downvotes: level.downCount,
		downloads: level.downloadCount,
		// An unlisted level was never published to the lists, so its creation counts
		publishedAt: new Date(String(level.publishedAt || level.createdAt)).toISOString(),
		coverUrl: coverUrlOf(level, origin),
		archiveUrl: `${origin}/api/files/${level.archiveHash}.zip`,
		archiveBytes: level.archiveSize,
		archiveSha256: level.archiveHash
	};
}

function parsePage(parameters: URLSearchParams): number {
	const page = Math.floor(Number(parameters.get('page')) || 0);
	return Math.min(lastPage, Math.max(0, page));
}

function parseOrder(parameters: URLSearchParams): string {
	const sort = parameters.get('sort') || 'new';
	if (sort === 'rating') return orders.rating;
	if (sort === 'downloads') return orders.downloads;
	if (sort === 'recommended') return orders.recommended;
	return orders.new;
}

export async function listPublicLevels(
	database: Queryable,
	parameters: URLSearchParams,
	origin: string
): Promise<{ levels: PublicLevel[]; hasMore: boolean }> {
	const filters: SearchFilters = parseSearchFilters(
		new URLSearchParams({
			q: parameters.get('query') || '',
			difficulty: parameters.get('difficulty') || '',
			handmade: parameters.get('handmade') || ''
		})
	);
	const start = parsePage(parameters) * pageSize;
	const query = selectLevels(`, ${recommendationField}`)
		.append(await matchingLevels(database, filters))
		.append(new BoundQuery(` ORDER BY ${parseOrder(parameters)}`))
		.append(surql` LIMIT ${pageSize + 1} START ${start}`);
	const found = await queryRows<LevelRow>(database, query);
	return {
		levels: found.slice(0, pageSize).map((level) => toPublicLevel(level, origin)),
		hasMore: found.length > pageSize
	};
}

/** By id; leaves out the ones that not everybody may see. */
export async function publicLevelsOf(
	database: Queryable,
	ids: string[],
	origin: string
): Promise<Map<string, PublicLevel>> {
	if (ids.length === 0) return new Map();
	const query = selectLevels().append(surql` WHERE id IN ${ids.map(levelRecord)}`);
	const found = await queryRows<LevelRow>(database, query);
	return new Map(
		found.filter(isAccessible).map((level) => [level.id, toPublicLevel(level, origin)])
	);
}

export async function findPublicLevel(
	database: Queryable,
	id: string,
	origin: string
): Promise<PublicLevel | undefined> {
	const level = await findLevel(database, id);
	if (!level || !isAccessible(level)) return undefined;
	return toPublicLevel(level, origin);
}
