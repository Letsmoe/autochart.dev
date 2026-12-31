/** The last step: an empty level with a longer song, opened in the normal editor. */
import { saveDraft } from '#lib/editor/draftStore.ts';
import { newProgressId } from '#lib/shared/levelsInProgress.ts';
import { lessonLevel } from './level.ts';
import { loadSong } from './openLesson.ts';

/** Returns the id of the draft the editor is to open. */
export async function startOwnSong(): Promise<string> {
	const id = newProgressId();
	const level = lessonLevel('yourTurn', await loadSong('yourTurn'));
	await saveDraft({ id, level, publishedId: '' });
	return id;
}
