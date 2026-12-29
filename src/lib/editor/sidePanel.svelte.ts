/** Which tab of the editor's side panel is chosen, and whether the panel is open. Remembered by this browser. */

const storageKey = 'editor-side-panel';

interface Stored {
	tab?: string;
	isClosed?: boolean;
}

function stored(): Stored {
	try {
		return JSON.parse(localStorage.getItem(storageKey) || '{}') as Stored;
	} catch {
		return {};
	}
}

export class SidePanel {
	tab = $state('edit');
	isOpen = $state(true);

	restore(): void {
		const { tab, isClosed } = stored();
		if (typeof tab === 'string') this.tab = tab;
		this.isOpen = isClosed !== true;
	}

	/** Chooses a tab and leaves the panel open or closed. */
	choose(tab: string): void {
		this.tab = tab;
		this.remember();
	}

	show(tab: string): void {
		this.isOpen = true;
		this.choose(tab);
	}

	close(): void {
		this.isOpen = false;
		this.remember();
	}

	private remember(): void {
		const state: Stored = { tab: this.tab, isClosed: !this.isOpen };
		localStorage.setItem(storageKey, JSON.stringify(state));
	}
}
