/** The pictures of sabers and shapes in lists. */
import { ModelPictures } from './modelPictures';

export const saberPictures = new ModelPictures(async (canvas) => {
	const { SaberStudio } = await import('./saberStudio');
	return new SaberStudio(canvas);
});

/** Slightly from the side, so that their depth is seen. */
export const shapePictures = new ModelPictures(
	async (canvas) => {
		const { ShapeStudio } = await import('./shapeStudio');
		return new ShapeStudio(canvas);
	},
	0.5,
	0.3
);
