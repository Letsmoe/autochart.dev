/** Plays a clip as it will be, before it is made. */
import type { ClipStudio } from './studio';
import { sampleCountOf } from './timing';

const framesPerSecond = 60;

export class ClipPlayer {
	private readonly context = new AudioContext();
	private source: AudioBufferSourceNode | undefined;
	private frame = 0;
	/** Raised with every start and stop, so that an older start that is still mixing gives up. */
	private turn = 0;

	constructor(private readonly studio: ClipStudio) {}

	/** Over and over, from the start of the span. */
	async play(): Promise<void> {
		this.stop();
		const turn = this.turn;
		const { length } = this.studio.span;
		const sound = await this.studio.soundtrack(sampleCountOf(length, framesPerSecond));
		await this.context.resume();
		if (turn !== this.turn) return;
		const source = this.context.createBufferSource();
		source.buffer = sound;
		source.loop = true;
		source.connect(this.context.destination);
		source.start();
		this.source = source;
		this.follow(this.context.currentTime, sound.duration);
	}

	stop(): void {
		this.turn++;
		cancelAnimationFrame(this.frame);
		this.source?.stop();
		this.source = undefined;
	}

	dispose(): void {
		this.stop();
		void this.context.close();
	}

	private follow(startedAt: number, duration: number): void {
		const update = () => {
			// Not every browser tells how late its sound is
			const latency = this.context.outputLatency || 0;
			const heard = this.context.currentTime - latency - startedAt;
			this.studio.draw(Math.max(0, heard) % duration);
			this.frame = requestAnimationFrame(update);
		};
		this.frame = requestAnimationFrame(update);
	}
}
