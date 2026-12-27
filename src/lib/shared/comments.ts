/** What the server and the level's page agree on about comments. */

export const commentLength = 1000;

export interface LevelComment {
	id: string;
	text: string;
	authorId: string;
	authorName: string;
	/** ISO 8601 */
	createdAt: string;
}

/** Newest first. */
export interface CommentPage {
	comments: LevelComment[];
	hasMore: boolean;
}
