/** Headsets linked to an account and the songs they fetch, as the browser and the server know them. */

export interface LinkedHeadset {
	id: string;
	/** ISO 8601 */
	linkedAt: string;
	lastSeenAt: string;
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

export const headsetLimits = {
	headsets: 5,
	songs: 200,
	songBytes: 30_000_000,
	totalBytes: 500_000_000,
	nameLength: 120
};

export const headsetSongsPath = '/api/headset-songs';
