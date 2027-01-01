/** Small pictures of models for lists. */
import type { SaberMesh } from '#lib/sabers/model.ts';
import { StudioPictures } from './studioPictures';
import type { ModelStudio, SaberColors } from './studioRoom';

type Studio = ModelStudio & { canvas: HTMLCanvasElement };

export class ModelPictures {
	private readonly pictures: StudioPictures<Studio>;

	constructor(
		createStudio: (canvas: HTMLCanvasElement) => Promise<Studio>,
		/** In radians. */
		private readonly turn = 0,
		private readonly tilt = 0
	) {
		this.pictures = new StudioPictures(createStudio);
	}

	/** For a canvas that is drawn once it comes into sight, since every published model is a file of its own. */
	inSight(load: () => Promise<SaberMesh>, colors: SaberColors) {
		return this.pictures.inSight(async (studio) => {
			const mesh = await load();
			await new Promise<void>((resolve) => {
				studio.show(mesh, colors, resolve);
				if (mesh.textures.length === 0) {
					resolve();
				}
			});
			studio.render(this.turn, this.tilt);
		});
	}
}
