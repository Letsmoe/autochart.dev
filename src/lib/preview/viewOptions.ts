/** The choices of how the 3D view is shown, for the player and the editor. */
import type { Quality } from './scene';

export const cameraOptions = [
	{ value: 'player', label: 'Player view' },
	{ value: 'free', label: 'Free camera' }
];

/** While somebody's recorded play is shown. */
export const replayCameraOptions = [...cameraOptions, { value: 'eyes', label: 'Their eyes' }];

export const qualityOptions = [
	{ value: 'low', label: 'Low' },
	{ value: 'medium', label: 'Medium' },
	{ value: 'high', label: 'High' }
];

export const speedOptions = [0.25, 0.5, 0.75, 1, 1.5, 2].map((speed) => ({
	value: String(speed),
	label: `${speed}×`
}));

const qualityKey = 'preview-quality';

/** A browser may forbid storage, such as to a page in a frame of another website. */
function storedValue(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

/** What this browser was set to last. */
export function storedQuality(): Quality {
	const stored = storedValue(qualityKey);
	if (qualityOptions.some((option) => option.value === stored)) return stored as Quality;
	return 'medium';
}

export function storeQuality(quality: string): void {
	try {
		localStorage.setItem(qualityKey, quality);
	} catch {
		// Without storage the choice lasts as long as the page
	}
}

const workLightKey = 'editor-work-light';

export function storedWorkLight(): boolean {
	return localStorage.getItem(workLightKey) !== 'off';
}

export function storeWorkLight(isOn: boolean): void {
	if (isOn) {
		localStorage.removeItem(workLightKey);
		return;
	}
	localStorage.setItem(workLightKey, 'off');
}
