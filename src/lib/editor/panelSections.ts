/** Which parts of the side panels are open. Remembered by this browser. */

const storageKey = 'editor-panel-sections';

function stored(): Record<string, boolean> {
	try {
		return JSON.parse(localStorage.getItem(storageKey) || '{}') as Record<string, boolean>;
	} catch {
		return {};
	}
}

export function isSectionOpen(id: string, startsOpen: boolean): boolean {
	return stored()[id] ?? startsOpen;
}

export function rememberSection(id: string, isOpen: boolean): void {
	localStorage.setItem(storageKey, JSON.stringify({ ...stored(), [id]: isOpen }));
}
