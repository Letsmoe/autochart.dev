/** What of a level goes to other websites: its embedded preview, link cards and oEmbed. */
import { services } from '#lib/server/app.ts';
import { thumbnailPixels } from '#lib/server/songs/mediaTools.ts';
import { embedCode, embedSize, type FrameSize } from '#lib/shared/embed.ts';
import { canView } from './access';
import { findLevel, toCard, type LevelRow } from './levelRecords';

const levelPagePath = /^\/levels\/([a-z0-9]+)$/;

/** Other websites are strangers, whoever looks at them. */
function isShareable(level: LevelRow): boolean {
	return canView(level, undefined);
}

export async function findShareableLevel(id: string): Promise<LevelRow | undefined> {
	const level = await findLevel(services().surreal, id);
	if (!level || !isShareable(level)) return undefined;
	return level;
}

function coverUrlOf(level: LevelRow, origin: string): string {
	const { coverAddress } = toCard(level);
	if (!coverAddress) return '';
	return `${origin}${coverAddress}`;
}

/** The addresses and code that a level's page offers for sharing. Nothing for what only some may see. */
export function sharingOf(level: LevelRow, origin: string) {
	if (!isShareable(level)) return undefined;
	const pageUrl = `${origin}/levels/${level.id}`;
	return {
		pageUrl,
		coverUrl: coverUrlOf(level, origin),
		oEmbedUrl: `${origin}/oembed?url=${encodeURIComponent(pageUrl)}&format=json`,
		embedCode: embedCode(origin, level)
	};
}

/** The level of an address of this site's level pages, and nothing for any other address. */
export function levelIdOfAddress(address: string, origin: string): string | undefined {
	if (!URL.canParse(address)) return undefined;
	const url = new URL(address);
	if (url.origin !== origin || url.username || url.password) return undefined;
	return levelPagePath.exec(url.pathname)?.[1];
}

function limitOf(value: string | null): number {
	const limit = Number(value);
	if (!Number.isInteger(limit) || limit <= 0) return Number.POSITIVE_INFINITY;
	return limit;
}

/** The usual size, made smaller to what the asking website has room for. */
export function frameSizeWithin(parameters: URLSearchParams): FrameSize {
	const widthForHeight = Math.floor((limitOf(parameters.get('maxheight')) * 16) / 9);
	const width = Math.min(embedSize.width, limitOf(parameters.get('maxwidth')), widthForHeight);
	return { width, height: Math.round((width * 9) / 16) };
}

function thumbnailFields(level: LevelRow, origin: string, parameters: URLSearchParams) {
	const coverUrl = coverUrlOf(level, origin);
	const room = Math.min(limitOf(parameters.get('maxwidth')), limitOf(parameters.get('maxheight')));
	if (!coverUrl || room < thumbnailPixels) return {};
	return {
		thumbnail_url: coverUrl,
		thumbnail_width: thumbnailPixels,
		thumbnail_height: thumbnailPixels
	};
}

/** See https://oembed.com. The page's own tags name the mapper, so no author is added. */
export function oEmbedOf(level: LevelRow, origin: string, parameters: URLSearchParams) {
	const size = frameSizeWithin(parameters);
	return {
		version: '1.0',
		type: 'rich',
		title: level.title,
		provider_name: 'AutoChart',
		provider_url: origin,
		...thumbnailFields(level, origin, parameters),
		...size,
		html: embedCode(origin, level, size)
	};
}
