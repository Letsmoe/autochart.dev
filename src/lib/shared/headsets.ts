/** Headsets linked to an account and the songs they fetch, as the browser and the server know them. */

export interface LinkedHeadset {
	id: string;
	/** ISO 8601 */
	linkedAt: string;
	lastSeenAt: string;
}

export interface SyncedHeadset {
	id: string;
	/** Of the level on it, compared with the one in the account. */
	state: 'current' | 'outdated' | 'missing';
	/** ISO 8601, unless it never had the level. */
	syncedAt?: string;
}

/** Where a level in progress is. Headsets only get levels that the account has with their song. */
export interface LevelSync {
	level: 'ready' | 'withoutSong' | 'missing';
	headsets: SyncedHeadset[];
}

export interface HeadsetSong {
	id: string;
	/** The file name without its extension. */
	name: string;
	/** With the dot, such as `.mp3`. */
	extension: string;
	bytes: number;
	/** Of the file. */
	sha256: string;
}

/** A level in progress, as a headset sees it. */
export interface HeadsetLevel {
	id: string;
	/** Goes up with every change. */
	revision: number;
	songName: string;
	songAuthorName: string;
	hasSong: boolean;
}

export const headsetLimits = {
	headsets: 5,
	songs: 200,
	songBytes: 30_000_000,
	totalBytes: 500_000_000,
	nameLength: 120
};

export const headsetSongsPath = '/api/headset-songs';
