/** The pictures of a few objects of a level, such as those of a hint. */
import type { Beatmap } from '#lib/level/index.ts';
import type { LevelColors } from './colors';
import { StudioPictures } from './studioPictures';

const pictures = new StudioPictures(async (canvas) => {
	const { ObjectStudio } = await import('./objectStudio');
	return new ObjectStudio(canvas);
});

/** For a canvas that is drawn once it comes into sight. The beats of `objects` are metres behind the front. */
export function pictureOfObjects(objects: Beatmap, colors: LevelColors) {
	return pictures.inSight((studio) => studio.render(objects, colors));
}
