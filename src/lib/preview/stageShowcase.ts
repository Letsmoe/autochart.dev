/** A stage without a level, lit in one colour and slowly moving, as the background of a page. */
import { emptyShow } from '#lib/elements/model.ts';
import { emptyBeatmap } from '#lib/level/index.ts';
import { mixColors } from '#lib/shared/profileColors.ts';
import { stageColors } from './colors';
import type { PreviewContent } from './content';
import { FrameLimit } from './frameLimit';
import { PreviewScene } from './scene';

/** Enough for slow movements, and half the work of the usual rate. */
const framesPerSecond = 30;
const paleShare = 0.45;

function showcaseContent(environmentName: string, color: string): PreviewContent {
	const pale = mixColors(color, '#ffffff', paleShare);
	return {
		beatmap: emptyBeatmap(),
		beatsPerMinute: 120,
		noteJumpSpeed: 16,
		noteJumpOffset: 0,
		environmentName,
		colors: {
			...stageColors(environmentName),
			environmentLeft: color,
			environmentRight: pale,
			boostLeft: color,
			boostRight: pale
		},
		show: emptyShow,
		saber: undefined
	};
}

export class StageShowcase {
	private readonly scene: PreviewScene;
	private readonly limit = new FrameLimit(framesPerSecond);
	private readonly observer: ResizeObserver;
	private frame = 0;

	/** `onstage` is called once there is something to see. Throws if the browser cannot draw it. */
	constructor(
		canvas: HTMLCanvasElement,
		environmentName: string,
		color: string,
		onstage: () => void
	) {
		this.scene = new PreviewScene(canvas, false);
		this.scene.onstage = onstage;
		// Leaves out sabers and cuts
		this.scene.editing = true;
		this.scene.playing = true;
		this.scene.setContent(showcaseContent(environmentName, color));
		this.scene.resize(canvas.clientWidth, canvas.clientHeight);
		this.observer = new ResizeObserver(([entry]) => {
			this.scene.resize(entry.contentRect.width, entry.contentRect.height);
		});
		this.observer.observe(canvas);
		document.addEventListener('visibilitychange', this.follow);
		this.follow();
	}

	dispose(): void {
		cancelAnimationFrame(this.frame);
		document.removeEventListener('visibilitychange', this.follow);
		this.observer.disconnect();
		this.scene.dispose();
	}

	/** Stands still while nobody can see it. */
	private follow = (): void => {
		cancelAnimationFrame(this.frame);
		if (document.hidden) return;
		this.frame = requestAnimationFrame(this.draw);
	};

	private draw = (now: number): void => {
		this.frame = requestAnimationFrame(this.draw);
		if (this.limit.allows(now)) this.scene.render(now / 1000);
	};
}
