/** Which songs may be in a clip. */
import { isAccessible, type LevelRow } from '#lib/server/levels/levelRecords.ts';
import type { ClipRights } from '#lib/shared/clips/clipRights.ts';
import { isSongLicence, songLicences, type SongLicenceId } from '#lib/shared/songLicences.ts';

interface ClipLicence {
	needsAttribution: boolean;
	isShareAlike: boolean;
}

/**
 * Licences that allow sharing and adapting a song, also on platforms that make money with it. A licence that
 * is missing here allows no clips.
 */
const clipLicences: Partial<Record<SongLicenceId, ClipLicence>> = {
	cc0: { needsAttribution: false, isShareAlike: false },
	ccBy3: { needsAttribution: true, isShareAlike: false },
	ccBy4: { needsAttribution: true, isShareAlike: false },
	ccBySa4: { needsAttribution: true, isShareAlike: true }
};

/** Undefined where no clip of the level may be made. */
export function clipRightsOf(level: LevelRow): ClipRights | undefined {
	const id: string = level.songLicence;
	if (!isAccessible(level) || !isSongLicence(id)) return undefined;
	const licence = clipLicences[id];
	if (licence === undefined) return undefined;
	const { songName: title, songAuthorName: artist, songSource: source } = level;
	// Nobody can be credited without a name and an address
	if (licence.needsAttribution && (!artist || !source)) return undefined;
	const { name: licenceName, address: licenceAddress } = songLicences[id];
	const mapper = level.levelAuthorName || level.ownerName;
	return { title, artist, licenceName, licenceAddress, source, mapper, ...licence };
}
