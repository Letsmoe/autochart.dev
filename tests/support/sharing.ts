/** Everything about unfinished levels, put together as on the server. */
import type { Surreal } from 'surrealdb';
import type { LevelService } from '#lib/server/levels/levelService.ts';
import { LevelsInProgress } from '#lib/server/levels/levelsInProgress.ts';
import { ProgressSongs } from '#lib/server/levels/progressSongs.ts';
import { OpenLevels } from '#lib/server/sharing/openLevels.ts';
import { Rooms } from '#lib/server/sharing/rooms.ts';
import { SharedLevels } from '#lib/server/sharing/sharedLevels.ts';
import { AccountSongFiles } from '#lib/server/songs/accountSongFiles.ts';
import type { BlobStorage } from '#lib/server/storage/blobStorage.ts';
import { newProgressId } from '#lib/shared/levelsInProgress.ts';
import { createLevelUpload, ownSong } from './levelFixture';
import { makeSong } from './songs';

export function createSharing(surreal: Surreal, storage: BlobStorage, service: LevelService) {
	const rooms = new Rooms(surreal);
	const files = new AccountSongFiles(surreal, storage);
	const songs = new ProgressSongs(surreal, files, (hash) => service.isSongRefused(hash));
	const levels = new LevelsInProgress(surreal, songs, (id) => rooms.save(id));
	const shared = new SharedLevels(surreal, rooms);
	const open = new OpenLevels(surreal, shared, levels, service);

	async function createLevel(owner: { id: string }, songName: string): Promise<string> {
		const id = newProgressId();
		const upload = { content: createLevelUpload({ songName }), cover: undefined, publishedId: '' };
		await levels.save(owner, id, { ...upload, basedOn: 0 });
		await levels.keepSong(owner, id, makeSong(songName));
		return id;
	}

	async function openLevel(
		owner: { id: string },
		songName: string,
		audience: 'link' | 'everybody' = 'link'
	): Promise<{ id: string; openLevelId: string }> {
		const id = await createLevel(owner, songName);
		await open.open(owner, id, audience, ownSong);
		const { openLevelId } = await open.viewingOf(id);
		return { id, openLevelId };
	}

	return { levels, shared, open, createLevel, openLevel };
}
