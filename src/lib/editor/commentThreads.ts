/** Comments on parts of a song, in threads and by difficulty. */
import type { Difficulty } from '#lib/level/index.ts';
import { keyOf, labelOf } from '#lib/preview/levelChoice.ts';
import type { SectionComment } from '#lib/shared/sectionComments.ts';

export interface CommentThread {
	first: SectionComment;
	/** Oldest first. */
	answers: SectionComment[];
}

/** The threads of one difficulty. */
export interface ThreadGroup {
	/** Like `Standard/Expert`. */
	difficulty: string;
	label: string;
	/** Whether the level still has it. */
	exists: boolean;
	threads: CommentThread[];
}

/** By their place in the song. Answers whose comment is missing are left out. */
export function threadsOf(comments: SectionComment[]): CommentThread[] {
	return comments
		.filter(({ parentId }) => parentId === '')
		.sort((one, other) => one.startSeconds - other.startSeconds)
		.map((first) => ({
			first,
			answers: comments
				.filter(({ parentId }) => parentId === first.id)
				.sort((one, other) => one.createdAt.localeCompare(other.createdAt))
		}));
}

/** The threads on one difficulty. */
export function threadsOn(difficulty: Difficulty, threads: CommentThread[] = []): CommentThread[] {
	const key = keyOf(difficulty);
	return threads.filter(({ first }) => first.difficulty === key);
}

/** Without a comment and the answers to it. */
export function withoutComment(comments: SectionComment[], goneId: string): SectionComment[] {
	return comments.filter(({ id, parentId }) => id !== goneId && parentId !== goneId);
}

/** With a new comment, or a newer state of one. */
export function withComment(comments: SectionComment[], comment: SectionComment): SectionComment[] {
	return [...comments.filter(({ id }) => id !== comment.id), comment];
}

function labelOfGone(difficulty: string): string {
	const [characteristic, name] = difficulty.split('/');
	return labelOf({ characteristic, name } as Difficulty);
}

/** The shown difficulty first, those that were deleted last. Only those that somebody commented on. */
export function groupsOf(
	threads: CommentThread[],
	difficulties: Difficulty[],
	shown: Difficulty
): ThreadGroup[] {
	const known = new Map(difficulties.map((difficulty) => [keyOf(difficulty), difficulty]));
	const commented = threads.map(({ first }) => first.difficulty);
	const keys = new Set([keyOf(shown), ...known.keys(), ...commented]);
	return [...keys]
		.map((difficulty) => {
			const found = known.get(difficulty);
			let label = labelOfGone(difficulty);
			if (found !== undefined) label = labelOf(found);
			return {
				difficulty,
				label,
				exists: found !== undefined,
				threads: threads.filter(({ first }) => first.difficulty === difficulty)
			};
		})
		.filter((group) => group.threads.length > 0);
}
