/** The placement grids somebody saved under a name. Remembered by this browser. */
import { builtInPresets, checkedGrid, type GridPreset, type PlacementGrid } from './placementGrid';

const storageKey = 'editor-grid-presets';
const mostPresets = 30;
const longestName = 30;

function storedPresets(): GridPreset[] {
	try {
		const stored = JSON.parse(localStorage.getItem(storageKey) || '[]') as GridPreset[];
		return stored.map(({ name, grid }) => ({ name: String(name), grid: checkedGrid(grid) }));
	} catch {
		return [];
	}
}

export class GridPresets {
	own = $state.raw<GridPreset[]>([]);

	get all(): GridPreset[] {
		return [...builtInPresets, ...this.own];
	}

	restore(): void {
		this.own = storedPresets();
	}

	/** Replaces an own one of the same name. Returns why that is not possible, if so. */
	save(name: string, grid: PlacementGrid): string {
		const trimmed = name.trim().slice(0, longestName);
		if (trimmed === '') {
			return 'Give the grid a name first.';
		}
		if (builtInPresets.some((preset) => preset.name === trimmed)) {
			return 'One of the grids that are always here has this name.';
		}
		const others = this.own.filter((preset) => preset.name !== trimmed);
		if (others.length >= mostPresets) {
			return `Up to ${mostPresets} grids can be saved.`;
		}
		this.keep([...others, { name: trimmed, grid }]);
		return '';
	}

	remove(name: string): void {
		this.keep(this.own.filter((preset) => preset.name !== name));
	}

	private keep(presets: GridPreset[]): void {
		this.own = presets;
		localStorage.setItem(storageKey, JSON.stringify(presets));
	}
}
