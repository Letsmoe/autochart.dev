/** Characters a basic show can have. Each one nudges the network's choices, so that a show is of one piece. */
import type { NetworkHeader } from './showNetwork';

/** What a choice stands for: a name such as `ring`, or a number such as metres. */
type Meaning = string | number;
/** Added to the score of a choice. */
type Pull = (meaning: Meaning) => number;

interface ShowTheme {
	label: string;
	/** By the names of the network's slots. */
	pulls: Record<string, Pull>;
}

/** Points for names; what is not listed gets none. */
function names(points: Record<string, number>): Pull {
	return (meaning) => points[meaning] || 0;
}

/** Points for numbers from the lowest to the highest one. */
function between(lowest: number, highest: number, points: number): Pull {
	return (meaning) => Number(Number(meaning) >= lowest && Number(meaning) <= highest) * points;
}

const aroundLane = { x: between(-1.5, 1.5, 4), y: between(-1.5, 3, 3) };
const [alongRing, wholeRing] = [0, 360];

const themes = {
	tunnel: {
		label: 'Tunnel',
		pulls: {
			...aroundLane,
			type: names({ ring: 6, single: -4, row: -3, fan: -5 }),
			class: names({ bar: 2 }),
			count: between(6, 16, 8),
			along: between(alongRing, alongRing, 3),
			ring: between(5, 36, 3),
			covers: between(wholeRing, wholeRing, 2),
			depth: between(6, 40, 4),
			depthStep: between(3, 22, 3),
			move: names({ spin: 2, turn: 2, near: 2, away: 1 })
		}
	},
	pillars: {
		label: 'Pillars',
		pulls: {
			type: names({ row: 4, ring: -5, fan: -5 }),
			class: names({ bar: 4 }),
			lean: between(-1, 1, 4),
			tilt: between(0, 0, 3),
			length: between(8, 60, 2),
			depth: between(4, 40, 2),
			move: names({ rise: 2, fall: 1, near: 2, open: 1, grow: 2, spin: -3, turn: -3 })
		}
	},
	rays: {
		label: 'Rays',
		pulls: {
			type: names({ fan: 5, ring: -4, row: -1 }),
			class: names({ bar: 4 }),
			count: between(5, 24, 2),
			length: between(22, 100, 2),
			move: names({ spin: 3, turn: 3, open: 1 })
		}
	},
	frames: {
		label: 'Frames',
		pulls: {
			...aroundLane,
			class: names({ plate: 6, triangle: 6, block: 2, bar: -3 }),
			type: names({ single: 6, row: -4, fan: -5, ring: -4 }),
			lean: between(-1, 1, 2),
			tilt: between(0, 0, 4),
			length: between(8, 36, 4),
			depth: between(4, 12, 5),
			depthStep: between(3, 22, 3),
			move: names({ near: 2, turn: 2, spin: 2, grow: 1 })
		}
	},
	horizon: {
		label: 'Horizon',
		pulls: {
			type: names({ row: 3, ring: -3, fan: -2 }),
			class: names({ bar: 3 }),
			z: between(60, 400, 3),
			lean: between(-90, -75, 3),
			length: between(22, 200, 3),
			move: names({ rise: 3, fall: 2, open: 2, near: 1, spin: -2 })
		}
	}
} satisfies Record<string, ShowTheme>;

export type ShowThemeId = keyof typeof themes;

export const showThemeIds = Object.keys(themes) as ShowThemeId[];

export function themeLabel(id: ShowThemeId): string {
	return themes[id].label;
}

/** How many rings may shine at once. Only around the lane do several of them look tidy. */
export function mostRings(id: ShowThemeId): number {
	if (id === 'tunnel') {
		return 2;
	}
	return 1;
}

/** The same one for the same seed. */
export function themeOfSeed(seed: number): ShowThemeId {
	return showThemeIds[seed % showThemeIds.length];
}

const degreesOfCovers = [90, 180, 270, 360];

/** What each choice of a slot stands for, or nothing for slots without a meaning here. */
function meaningsOf({ names: known, tables }: NetworkHeader, slot: string): Meaning[] {
	const meanings: Record<string, Meaning[]> = {
		type: known.types,
		class: known.classes,
		move: known.moves,
		count: tables.counts,
		depth: tables.depths,
		length: tables.lengths,
		ring: tables.lengths,
		// The first choice is none
		depthStep: [0, ...tables.steps],
		lean: tables.leans,
		tilt: tables.tilts,
		x: tables.spots,
		y: tables.spots,
		z: tables.away,
		along: [0, 1, 2],
		covers: degreesOfCovers
	};
	return meanings[slot] || [];
}

/** What a theme adds to the score of a choice. */
export function themePull(
	header: NetworkHeader,
	id: ShowThemeId,
	slot: string,
	choice: number
): number {
	const pulls: Record<string, Pull> = themes[id].pulls;
	const meaning = meaningsOf(header, slot)[choice];
	if (!(slot in pulls) || meaning === undefined) {
		return 0;
	}
	return pulls[slot](meaning);
}
