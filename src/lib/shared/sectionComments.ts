/** Comments on a span of the song in one difficulty of a level in progress. */
import type { ProfileBadge } from './profiles';

export interface SectionComment {
	id: string;
	/** The comment it answers; empty for the first of a thread. */
	parentId: string;
	/** Characteristic and name, like `Standard/Expert`. */
	difficulty: string;
	/** Of the song. */
	startSeconds: number;
	endSeconds: number;
	text: string;
	authorId: string;
	authorName: string;
	authorBadge: ProfileBadge;
	/** Whether the author edits the level. */
	isMapper: boolean;
	isDone: boolean;
	/** Only mappers get to see those that are. */
	isHidden: boolean;
	/** ISO 8601 */
	createdAt: string;
}

/** What somebody writes. An answer takes its place from the comment it answers. */
export type NewSectionComment = Pick<
	SectionComment,
	'parentId' | 'difficulty' | 'startSeconds' | 'endSeconds' | 'text'
>;

export const sectionCommentLimits = {
	/** Of a level, with the answers. */
	perLevel: 1000,
	difficultyLength: 100,
	/** Of the longest song. */
	seconds: 3600
};
