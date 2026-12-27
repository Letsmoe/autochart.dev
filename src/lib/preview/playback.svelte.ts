/** The song's audio and the moment every view shows. */
import { FrameLimit } from './frameLimit';

// The audio's clock advances in small steps; the shown moment runs evenly and is pulled towards it.
const clockPull = 0.1;
const maxClockErrorSeconds = 0.08;

export class Playback {
	seconds = $state(0);
	playing = $state(false);
	durationSeconds = $state(0);
	speed = $state(1);
	private audio = new Audio();
	private address = '';

	constructor() {
		this.audio.onplay = () => this.followAudio();
		this.audio.onpause = () => {
			this.playing = false;
		};
		this.audio.ondurationchange = () => {
			if (Number.isFinite(this.audio.duration)) {
				this.durationSeconds = this.audio.duration;
			}
		};
	}

	/** Loaded whole, so jumping works without range requests. */
	load(song: Uint8Array): void {
		this.clear();
		this.address = URL.createObjectURL(new Blob([song as BlobPart], { type: 'audio/ogg' }));
		this.audio.src = this.address;
		this.setSpeed(this.speed);
	}

	clear(): void {
		this.audio.pause();
		this.audio.removeAttribute('src');
		URL.revokeObjectURL(this.address);
		this.seconds = 0;
		this.durationSeconds = 0;
	}

	toggle(): void {
		if (this.audio.paused) {
			void this.audio.play();
			return;
		}
		this.audio.pause();
	}

	/** Starts by itself after loading. Stays paused where the browser wants a click first. */
	async autoplay(): Promise<void> {
		try {
			await this.audio.play();
		} catch {
			this.playing = false;
		}
	}

	pause(): void {
		this.audio.pause();
	}

	seek(seconds: number): void {
		this.seconds = Math.min(Math.max(0, seconds), this.durationSeconds);
		this.audio.currentTime = this.seconds;
	}

	setSpeed(speed: number): void {
		this.speed = speed;
		this.audio.defaultPlaybackRate = speed;
		this.audio.playbackRate = speed;
	}

	private followAudio(): void {
		this.playing = true;
		let shownAt = performance.now();
		const limit = new FrameLimit();
		const update = (now: number) => {
			if (this.audio.paused) {
				return;
			}
			requestAnimationFrame(update);
			if (!limit.allows(now)) {
				return;
			}
			this.seconds = this.smoothedSeconds(((now - shownAt) / 1000) * this.speed);
			shownAt = now;
		};
		requestAnimationFrame(update);
	}

	private smoothedSeconds(elapsedSeconds: number): number {
		const expected = this.seconds + Math.max(0, elapsedSeconds);
		const error = this.audio.currentTime - expected;
		if (Math.abs(error) > maxClockErrorSeconds) {
			return this.audio.currentTime;
		}
		return expected + error * clockPull;
	}
}
