/**
 * Draws any moment of a clip onto a canvas, for the live preview and for the video alike. The 3D picture
 * comes from a view of its own that is never on the page.
 */
import type { PreviewContent } from '#lib/preview/content.ts';
import { PreviewScene } from '#lib/preview/scene.ts';
import type { Recording } from '#lib/shared/rankings/recording.ts';
import { clipStaging } from './framing';
import { drawOverlay, loadClipFonts, type ClipTexts } from './overlay';
import { decodedSong, mixedSoundtrack, playedCuts } from './soundtrack';
import { shortestSpanSeconds, suggestedSpan, type Span } from './span';
import { PlayTally, type FinalResult } from './tally';
import { clipSize } from './timing';

export interface ClipMaterial {
	content: PreviewContent;
	song: Uint8Array;
	recording: Recording;
	result: FinalResult;
	texts: ClipTexts;
}

/** Textures of uploaded pictures arrive shortly after their models. */
const textureMilliseconds = 500;

/**
 * Sabers and shapes that others uploaded may be shown on the site and in the game, not in videos elsewhere.
 */
function ownContent(content: PreviewContent): PreviewContent {
	let { saber } = content;
	if (saber?.source === 'published') saber = undefined;
	const elements = content.show.elements.filter(({ kind }) => kind !== 'uploaded');
	return { ...content, saber, show: { ...content.show, elements } };
}

export class ClipStudio {
	/** The span as it is set; the camera follows it. */
	span: Span;
	/** Of the song, or of the recording if that ends before. */
	readonly playSeconds: number;
	private readonly context: CanvasRenderingContext2D;
	private readonly picture = document.createElement('canvas');
	private readonly scene: PreviewScene;
	private readonly tally: PlayTally;

	private constructor(
		private readonly target: HTMLCanvasElement,
		private readonly material: ClipMaterial,
		private readonly song: AudioBuffer,
		isCalm: boolean
	) {
		const { recording, result } = material;
		const lastFrame = recording.frames.at(-1)?.seconds || song.duration;
		// A play that was given up early still has a clip of the shortest length
		this.playSeconds = Math.min(song.duration, Math.max(lastFrame, shortestSpanSeconds));
		this.span = suggestedSpan(recording.events, this.playSeconds);
		this.tally = new PlayTally(recording.events, result);
		target.width = clipSize.width;
		target.height = clipSize.height;
		this.context = target.getContext('2d', { alpha: false }) as CanvasRenderingContext2D;
		const staging = clipStaging(() => this.span, isCalm);
		this.scene = new PreviewScene(this.picture, isCalm, staging);
	}

	static async open(target: HTMLCanvasElement, material: ClipMaterial): Promise<ClipStudio> {
		const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const [song] = await Promise.all([decodedSong(material.song), loadClipFonts()]);
		const studio = new ClipStudio(target, material, song, isCalm);
		await studio.prepare();
		return studio;
	}

	/** `seconds` count from the start of the span. */
	draw(seconds: number): void {
		const songSeconds = this.span.start + seconds;
		this.scene.render(songSeconds);
		this.context.drawImage(this.picture, 0, 0, clipSize.width, clipSize.height);
		const tally = this.tally.at(songSeconds);
		const moment = { seconds, length: this.span.length, tally };
		drawOverlay(this.context, this.material.texts, moment);
	}

	get canvas(): HTMLCanvasElement {
		return this.target;
	}

	soundtrack(sampleCount: number): Promise<AudioBuffer> {
		const cuts = playedCuts(this.material.recording);
		return mixedSoundtrack(this.song, cuts, this.span, sampleCount);
	}

	dispose(): void {
		this.scene.dispose();
	}

	private async prepare(): Promise<void> {
		const { content, song, recording } = this.material;
		this.scene.playing = true;
		this.scene.setQuality('high');
		this.scene.resize(clipSize.width, clipSize.height);
		this.scene.setRecording(recording);
		this.scene.setContent(ownContent(content));
		this.scene.setSong(song);
		await this.scene.ready();
		this.scene.render(this.span.start);
		await new Promise((resolve) => setTimeout(resolve, textureMilliseconds));
	}
}
