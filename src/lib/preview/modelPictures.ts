/** Small pictures of models for lists. One hidden view draws all of a kind, since browsers allow few at a time. */
import type { SaberMesh } from '#lib/sabers/model.ts';
import type { ModelStudio, SaberColors } from './studioRoom';

const width = 360;
const height = 220;

type Studio = ModelStudio & { canvas: HTMLCanvasElement };

export class ModelPictures {
	private studio: Promise<Studio> | undefined;
	private queue: Promise<unknown> = Promise.resolve();

	constructor(
		private readonly createStudio: (canvas: HTMLCanvasElement) => Promise<Studio>,
		/** In radians. */
		private readonly turn = 0,
		private readonly tilt = 0
	) {}

	/** For a canvas that is drawn once it comes into sight, since every published model is a file of its own. */
	inSight(load: () => Promise<SaberMesh>, colors: SaberColors) {
		return (canvas: HTMLCanvasElement) => {
			const sight = new IntersectionObserver((entries) => {
				if (!entries.some((entry) => entry.isIntersecting)) {
					return;
				}
				sight.disconnect();
				this.draw(canvas, load, colors).catch((failure: unknown) =>
					console.warn('A model has no picture', failure)
				);
			});
			sight.observe(canvas);
			return () => sight.disconnect();
		};
	}

	/** One after another. Rejects if the model cannot be loaded or shown. */
	private draw(
		canvas: HTMLCanvasElement,
		load: () => Promise<SaberMesh>,
		colors: SaberColors
	): Promise<void> {
		const drawn = this.queue.then(() => this.drawNow(canvas, load, colors));
		this.queue = drawn.catch(() => undefined);
		return drawn;
	}

	private async drawNow(
		canvas: HTMLCanvasElement,
		load: () => Promise<SaberMesh>,
		colors: SaberColors
	): Promise<void> {
		const mesh = await load();
		const view = await this.openStudio();
		await new Promise<void>((resolve) => {
			view.show(mesh, colors, resolve);
			if (mesh.textures.length === 0) {
				resolve();
			}
		});
		view.render(this.turn, this.tilt);
		canvas.width = view.canvas.width;
		canvas.height = view.canvas.height;
		canvas.getContext('2d')?.drawImage(view.canvas, 0, 0);
	}

	private openStudio(): Promise<Studio> {
		if (this.studio === undefined) {
			this.studio = this.createStudio(document.createElement('canvas')).then((created) => {
				created.resize(width, height);
				return created;
			});
		}
		return this.studio;
	}
}
