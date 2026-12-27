/** How large the visitor made the parts of the workspace. Remembered by this browser. */

export type Pane = 'sidebar' | 'timeline';

const storageKey = 'editor-pane-sizes';

function storedSizes(): Partial<Record<Pane, number>> {
	try {
		return JSON.parse(localStorage.getItem(storageKey) || '{}') as Partial<Record<Pane, number>>;
	} catch {
		return {};
	}
}

export class PaneSizes {
	/** In pixels. Those that are missing have their usual size. */
	private sizes = $state.raw<Partial<Record<Pane, number>>>({});

	restore(): void {
		this.sizes = storedSizes();
	}

	/** As a CSS length; the layout keeps it within what fits the window. */
	lengthOf(pane: Pane, usual: string): string {
		const size = this.sizes[pane];
		if (!Number.isFinite(size)) {
			return usual;
		}
		return `${size}px`;
	}

	/** Without a size the pane goes back to its usual one. */
	set(pane: Pane, size: number | undefined): void {
		this.sizes = { ...this.sizes, [pane]: size };
		localStorage.setItem(storageKey, JSON.stringify(this.sizes));
	}
}
