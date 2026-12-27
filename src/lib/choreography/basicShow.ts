/** A first light show for a song, written by the network and made of elements a mapper can change afterwards. */
import type { ElementGroup, ElementShow, LightElement, Triple } from '#lib/elements/model.ts';
import { idsInLane } from '#lib/elements/playLane.ts';
import { formationCues } from './formationCues';
import { placedFormation } from './formationPlace';
import { sightOf } from './formationSight';
import type { NetworkHeader, ShowNetwork } from './showNetwork';
import { showScore } from './showChoice';
import { plannedStretches } from './showPlan';
import { themeOfSeed, type ShowThemeId } from './showThemes';
import { randomFrom, ShowWriter, type Formation } from './showWriter';
import { stretchBeats } from './songMeasures';

export interface BasicShowOptions {
	beatsPerMinute: number;
	/** From 0, sparse, to 1, full. */
	amount: number;
	/** Another one gives another show. */
	seed: number;
	/** Without one, the seed decides. */
	theme?: ShowThemeId;
	/** Only this part of the song, in beats, instead of the whole. */
	part?: [number, number];
}

/** Tried one after the other for what would be in the way of notes; metres to the side and up. */
const waysOut: [number, number][] = [
	[0, 0],
	[4, 0],
	[0, 5],
	[8, 0],
	[0, 10],
	[16, 6]
];
/** With more than this in view a formation gets darker, and so do all that shine at the same time. */
const [brightSight, brightTogether] = [6, 24];
const darkest = 0.25;
/** Written for every show, of which the best one is taken. */
const drafts = 6;
/** Everything a generated show adds has an id that begins like this. */
export const basicShowPrefix = 'basic-';
const idDigits = 36;

function moved(element: LightElement, [side, up]: [number, number]): LightElement {
	const [x, y, z] = element.position as Triple;
	const position: Triple = [x + side, y + up, z];
	if (side === 0) {
		return { ...element, position };
	}
	return { ...element, position, mirror: 'same' };
}

/** How far each formation is dimmed, so that neither it nor all that shine together wash out the notes. */
function dimmingsOf(header: NetworkHeader, formations: Formation[]): number[] {
	const sights = formations.map(({ choices }) => sightOf(header, choices));
	const together = new Map<number, number>();
	formations.forEach(({ acts }, index) => {
		for (const { stretch } of acts) {
			together.set(stretch, (together.get(stretch) || 0) + sights[index]);
		}
	});
	return formations.map(({ acts }, index) => {
		const fullest = Math.max(...acts.map(({ stretch }) => together.get(stretch) || 0));
		const share = Math.min(1, brightSight / sights[index], brightTogether / fullest);
		return Math.max(darkest, share);
	});
}

interface Drawing {
	header: NetworkHeader;
	beatsPerMinute: number;
	dimming: number;
	isStill: boolean;
	/** What the ids of the layers begin with. */
	id: string;
}

function layersOf(
	formation: Formation,
	{ header, beatsPerMinute, dimming, isStill, id }: Drawing,
	way: [number, number]
): LightElement[] {
	const placed = placedFormation(header, formation.choices);
	return placed.layers.map((plain, layer) => {
		const element = moved({ ...plain, id: `${id}-${layer}` }, way);
		const { position, rotation, scale } = element as Required<LightElement>;
		const base = { header, placed, beatsPerMinute, dimming, isStill };
		const room = { ...base, position, rotation, scale };
		const cues = formationCues(room, formation.acts, layer, placed.layers.length);
		return { ...element, cues };
	});
}

function isClear(elements: LightElement[]): boolean {
	return idsInLane({ elements, groups: [], paths: {}, stage: [] }).size === 0;
}

/** Beside or above the lane if it would hide notes, at rest if it cannot move there, or else nothing. */
function clearLayers(formation: Formation, drawing: Omit<Drawing, 'isStill'>): LightElement[] {
	for (const isStill of [false, true]) {
		const places = waysOut.map((way) => () => layersOf(formation, { ...drawing, isStill }, way));
		const clear = places.find((layers) => isClear(layers()));
		if (clear !== undefined) {
			return clear();
		}
	}
	return [];
}

function bestDraft(
	network: ShowNetwork,
	song: number[][],
	{ amount, seed, theme = themeOfSeed(seed) }: BasicShowOptions
): Formation[] {
	const plan = plannedStretches(song, amount);
	const written = Array.from({ length: drafts }, (_, draft) => {
		const random = randomFrom(seed * drafts + draft);
		return new ShowWriter(network, { amount, theme, random }).write(plan);
	});
	const scores = written.map((draft) => showScore(network.header, draft, song.length));
	return written[scores.indexOf(Math.max(...scores))];
}

/** What happens in a part of the song. A stretch belongs to it if most of it lies inside. */
function within(formations: Formation[], [first, end]: [number, number]): Formation[] {
	const isInside = (stretch: number) => {
		const middle = (stretch + 0.5) * stretchBeats;
		return middle >= first && middle < end;
	};
	return formations
		.map(({ choices, acts }) => ({
			choices,
			acts: acts.filter(({ stretch }) => isInside(stretch))
		}))
		.filter(({ acts }) => acts.length > 0);
}

/** All of it is in one group, so that it can be dimmed, moved or removed at once. */
export function basicShow(
	network: ShowNetwork,
	song: number[][],
	options: BasicShowOptions
): ElementShow {
	const { beatsPerMinute, seed, part = [0, Infinity] } = options;
	const formations = within(bestDraft(network, song, options), part);
	const name = `${basicShowPrefix}${seed.toString(idDigits)}`;
	const groups: ElementGroup[] = [];
	const { header } = network;
	const dimmings = dimmingsOf(header, formations);
	const elements = formations.flatMap((formation, index) => {
		const id = `${name}-${index}`;
		const layers = clearLayers(formation, {
			header,
			beatsPerMinute,
			dimming: dimmings[index],
			id
		});
		if (layers.length > 1) {
			groups.push({ id: `${name}-group-${index}`, members: layers.map(({ id }) => id) });
		}
		return layers;
	});
	const grouped = new Set(groups.flatMap(({ members }) => members));
	const single = elements.filter(({ id }) => !grouped.has(id)).map(({ id }) => id);
	const members = [...single, ...groups.map(({ id }) => id)];
	if (members.length > 0) {
		groups.push({ id: name, members });
	}
	return { elements, groups, paths: {}, stage: [] };
}
