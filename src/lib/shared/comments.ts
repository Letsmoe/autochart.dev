/** What the server and the level's page agree on about comments. */
import type { ProfileBadge } from './profiles';

export const commentLength = 1000;

export interface LevelComment {
	id: string;
	text: string;
	authorId: string;
	authorName: string;
	authorBadge: ProfileBadge;
	/** ISO 8601 */
	createdAt: string;
}

/** Newest first. */
export interface CommentPage {
	comments: LevelComment[];
	hasMore: boolean;
}
