/** When the frames of a clip are and how its picture and sound fade. */
export const clipSize = { width: 1080, height: 1920 };
export const sampleRate = 48_000;
export const fadeInSeconds = 0.4;
export const fadeOutSeconds = 0.7;

export function frameCountOf(lengthSeconds: number, framesPerSecond: number): number {
	return Math.round(lengthSeconds * framesPerSecond);
}

/** As long as all frames together, so that sound and picture end at once. */
export function sampleCountOf(lengthSeconds: number, framesPerSecond: number): number {
	const frames = frameCountOf(lengthSeconds, framesPerSecond);
	return Math.round((frames / framesPerSecond) * sampleRate);
}

/** 0 at the very start and end, 1 in between. */
export function fadeAt(seconds: number, lengthSeconds: number): number {
	const fadedIn = seconds / fadeInSeconds;
	const fadedOut = (lengthSeconds - seconds) / fadeOutSeconds;
	return Math.min(1, Math.max(0, Math.min(fadedIn, fadedOut)));
}

/** 0 before `from`, 1 from `until` on, smoothly in between. */
export function eased(seconds: number, from: number, until: number): number {
	const share = Math.min(1, Math.max(0, (seconds - from) / (until - from)));
	return share * share * (3 - 2 * share);
}
