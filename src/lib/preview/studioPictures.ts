/** Small pictures for lists. One hidden view draws all of a kind, since browsers allow few at a time. */

export interface PictureStudio {
	readonly canvas: HTMLCanvasElement;
	resize(width: number, height: number): void;
}

/** In pixels of the page. */
const width = 360;
const height = 220;

export class StudioPictures<Studio extends PictureStudio> {
	private studio: Promise<Studio> | undefined;
	private queue: Promise<unknown> = Promise.resolve();

	constructor(private readonly createStudio: (canvas: HTMLCanvasElement) => Promise<Studio>) {}

	/** For a canvas that is drawn once it comes into sight. `render` has the studio show what belongs on it. */
	inSight(render: (studio: Studio) => void | Promise<void>) {
		return (canvas: HTMLCanvasElement) => {
			const sight = new IntersectionObserver((entries) => {
				if (!entries.some((entry) => entry.isIntersecting)) {
					return;
				}
				sight.disconnect();
				this.draw(canvas, render).catch((failure: unknown) =>
					console.warn('A picture could not be drawn', failure)
				);
			});
			sight.observe(canvas);
			return () => sight.disconnect();
		};
	}

	/** One after another. Rejects if there is nothing to show. */
	private draw(
		canvas: HTMLCanvasElement,
		render: (studio: Studio) => void | Promise<void>
	): Promise<void> {
		const drawn = this.queue.then(async () => {
			const studio = await this.openStudio();
			await render(studio);
			canvas.width = studio.canvas.width;
			canvas.height = studio.canvas.height;
			canvas.getContext('2d')?.drawImage(studio.canvas, 0, 0);
		});
		this.queue = drawn.catch(() => undefined);
		return drawn;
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
