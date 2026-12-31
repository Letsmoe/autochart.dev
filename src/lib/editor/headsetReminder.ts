/** Whether this browser still has to be told, once, that levels can go to a headset by themselves. */

const seenKey = 'editor-headset-seen';

export function needsHeadsetReminder(
	storage: Pick<Storage, 'getItem'>,
	hasHeadset: boolean
): boolean {
	return !hasHeadset && storage.getItem(seenKey) === null;
}

export function rememberHeadsetReminder(storage: Pick<Storage, 'setItem'>): void {
	storage.setItem(seenKey, 'yes');
}
