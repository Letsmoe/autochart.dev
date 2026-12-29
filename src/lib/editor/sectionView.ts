/** Goes to where others are in the level, or to what they have commented on. */
import { keyOf } from '#lib/preview/levelChoice.ts';
import type { WatchedPerson } from '#lib/shared/openLevels.ts';
import { idIfShared } from '#lib/sharing/chosen.ts';
import type { CommentThread } from './commentThreads';
import type { EditorState, Span } from './editorState.svelte';
import type { LevelComments } from './levelComments.svelte';

const beatsWithoutSpan = 4;
/** What reaches viewers is a moment old, so somebody who plays the song is always a little ahead. */
const playingToleranceSeconds = 0.8;
const pausedToleranceSeconds = 0.05;

/** The bar from the cursor on, for a comment without a marked span. */
export function spanAtCursor({ playback, tempo }: EditorState): Span {
	const firstSeconds = Math.max(0, playback.seconds);
	const barEnd = tempo.seconds(tempo.beat(firstSeconds) + beatsWithoutSpan);
	const endSeconds = Math.max(firstSeconds, Math.min(barEnd, playback.durationSeconds));
	return { firstSeconds, endSeconds };
}

export function showDifficulty(editor: EditorState, index: number): void {
	if (editor.level.difficulties[index] === editor.difficulty) return;
	editor.difficultyIndex = index;
	editor.selection = new Set();
}

/** Marks the part a comment is about, in its difficulty if the level still has it. */
export function showThread(
	editor: EditorState,
	comments: LevelComments,
	{ first }: CommentThread
): void {
	comments.chosenId = first.id;
	const index = editor.level.difficulties.findIndex(
		(difficulty) => keyOf(difficulty) === first.difficulty
	);
	if (index < 0) return;
	showDifficulty(editor, index);
	editor.span = { firstSeconds: first.startSeconds, endSeconds: first.endSeconds };
	editor.playback.seek(first.startSeconds);
}

function playLike(editor: EditorState, isPlaying: boolean): void {
	if (isPlaying === editor.playback.playing) return;
	if (isPlaying) {
		void editor.playback.autoplay();
		return;
	}
	editor.playback.pause();
}

/** Shows what somebody who edits the level sees and hears. */
export function keepUpWith(editor: EditorState, person: WatchedPerson): void {
	const { difficultyId, seconds = 0, isPlaying = false } = person;
	const index = editor.level.difficulties.findIndex((other) => idIfShared(other) === difficultyId);
	if (index >= 0) showDifficulty(editor, index);
	playLike(editor, isPlaying);
	let tolerance = pausedToleranceSeconds;
	if (isPlaying) tolerance = playingToleranceSeconds;
	if (Math.abs(editor.playback.seconds - seconds) > tolerance) editor.playback.seek(seconds);
}
