/** An editor around a lesson's song, on a beatmap of the lesson. */
import { EditorState } from '#lib/editor/editorState.svelte.ts';
import type { Beatmap } from '#lib/level/index.ts';
import type { Lesson } from './lessons/lesson.ts';
import { lessonLevel } from './level.ts';
import { songAddress, type SongId } from './songs.ts';

export async function loadSong(id: SongId): Promise<Uint8Array> {
	const response = await fetch(songAddress(id));
	if (!response.ok) {
		throw new Error('The music of this lesson could not be loaded.');
	}
	return new Uint8Array(await response.arrayBuffer());
}

export function openLesson(lesson: Lesson, audio: Uint8Array, beatmap: Beatmap): EditorState {
	const level = lessonLevel(lesson.song, audio, beatmap);
	const editor = new EditorState(level, { progressId: '', publishedId: '', isKept: true });
	editor.mode = lesson.mode;
	editor.snap = lesson.snap;
	editor.direction = lesson.direction;
	if (lesson.tools.length > 0) {
		editor.tool = lesson.tools[lesson.tools.length - 1];
	}
	return editor;
}
