/** Levels that are being worked on in the editor, as the browser and the server list them. */

export interface LevelInProgress {
	id: string;
	/** Of the published level it was opened from, or empty. */
	publishedId: string;
	songName: string;
	songAuthorName: string;
	difficulties: { characteristic: string; name: string; notes: number }[];
	/** Milliseconds since 1970. */
	editedAt: number;
	/** Of a small square picture, or empty. */
	coverAddress: string;
	/** Counts the changes the server knows; 0 for a level it does not know. */
	revision: number;
	/** Whether the account has the song. */
	hasSong: boolean;
	/** Of the account it belongs to, if that is somebody else's. */
	ownerName?: string;
}

export const progressLimits = {
	contentBytes: 20_000_000,
	contentBytesPerUser: 300_000_000,
	unpackedBytes: 180_000_000,
	coverBytes: 60_000,
	songBytes: 30_000_000,
	songBytesPerUser: 500_000_000,
	levelsPerUser: 200
};

export const progressPath = '/api/levels-in-progress';
export const revisionHeader = 'x-level-revision';
export const publishedIdHeader = 'x-published-level';

const progressId = /^[a-f0-9]{32}$/;

export function isProgressId(value: string): boolean {
	return progressId.test(value);
}

export function newProgressId(): string {
	return crypto.randomUUID().replaceAll('-', '');
}
