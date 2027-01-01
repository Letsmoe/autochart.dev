/**
 * Carries lights over to a stage that is lit another way. In between, lights are cues for the five places of
 * the classic stages; the lamp groups of newer stages are sorted into these by their names. Movements stay
 * behind, since every stage moves other things.
 */
import type {
	BasicEvent,
	Beatmap,
	ColorBox,
	ColorStep,
	Difficulty,
	EventGroup,
	Level
} from '#lib/level/index.ts';
import { stageInfo, type StageGroup } from '#lib/preview/stages/catalog.ts';
import {
	brushOfValue,
	colorBox,
	eventValue,
	stepsOfBrush,
	type LightBrush,
	type LightColor,
	type LightStyle
} from './lighting';

/** The types of the classic light events. */
const places = { back: 0, rings: 1, left: 2, right: 3, centre: 4 };
const placeCount = Object.keys(places).length;
/** Lasers that a few classic stages have in addition. */
const placesOfFurtherTypes = new Map([
	[6, places.left],
	[7, places.right],
	[10, places.left],
	[11, places.right]
]);
const placesByName: [RegExp, number][] = [
	[/\b(left|l)\b/i, places.left],
	[/\b(right|r)\b/i, places.right],
	[/ring|circ|tunnel|square|triangle|spiral/i, places.rings],
	[/top|back|\bbg\b|distant|far|building|star|infinite/i, places.back]
];

interface Cue extends LightBrush {
	beat: number;
	place: number;
}

const keeps = 2;
const fades = 1;

function placeOfGroup({ name }: StageGroup): number {
	const found = placesByName.find(([pattern]) => pattern.test(name));
	if (found === undefined) {
		return places.centre;
	}
	return found[1];
}

/** The lamp groups of each place. A place the stage does not have gets some of the others. */
function groupsByPlace(groups: StageGroup[]): StageGroup[][] {
	const colored = groups.filter((group) => group.colors);
	return Array.from({ length: placeCount }, (_, place) => {
		const own = colored.filter((group) => placeOfGroup(group) === place);
		if (own.length > 0) {
			return own;
		}
		return colored.filter((_group, index) => index % placeCount === place % colored.length);
	});
}

function placeOfType(type: number): number | undefined {
	if (type < placeCount) {
		return type;
	}
	return placesOfFurtherTypes.get(type);
}

function cuesOfEvents(events: BasicEvent[]): Cue[] {
	return events.flatMap(({ beat, type, value, floatValue }) => {
		const place = placeOfType(type);
		if (place === undefined) {
			return [];
		}
		return [{ beat, place, ...brushOfValue(value), brightness: floatValue }];
	});
}

function styleOf(step: ColorStep): LightStyle {
	if (step.transition === fades) {
		return 'transition';
	}
	if (step.brightness === 0) {
		return 'off';
	}
	return 'on';
}

/** Of cues for one place at one moment, only the brightest is left. */
function brightestOnly(cues: Cue[]): Cue[] {
	const chosen = new Map<string, Cue>();
	for (const cue of cues) {
		const key = `${cue.place}/${cue.beat.toFixed(3)}`;
		const other = chosen.get(key);
		if (other === undefined || cue.brightness > other.brightness) {
			chosen.set(key, cue);
		}
	}
	return [...chosen.values()].sort((first, second) => first.beat - second.beat);
}

function cuesOfGroups(events: EventGroup<ColorBox>[], groups: StageGroup[]): Cue[] {
	const placeById = new Map(groups.map((group) => [group.id, placeOfGroup(group)]));
	const cues = events.flatMap((event) => {
		const place = placeById.get(event.group);
		if (place === undefined) {
			return [];
		}
		return event.boxes
			.flatMap((box) => box.steps)
			.filter((step) => step.transition !== keeps && step.color >= 0)
			.map((step) => ({
				beat: event.beat + step.beat,
				place,
				color: step.color as LightColor,
				style: styleOf(step),
				brightness: step.brightness
			}));
	});
	return brightestOnly(cues);
}

function eventsOfCues(cues: Cue[]): BasicEvent[] {
	return cues.map(({ beat, place, color, style, brightness }) => ({
		beat,
		type: place,
		value: eventValue(color, style),
		floatValue: brightness
	}));
}

/** The steps of a cue end before the next one begins. */
function boxOfCue(cue: Cue, nextBeat: number): ColorBox {
	const longest = (nextBeat - cue.beat) * 0.9;
	const steps = stepsOfBrush(cue).map((step) => ({
		...step,
		beat: Math.min(step.beat, longest)
	}));
	return colorBox(steps);
}

function groupsOfCues(cues: Cue[], groups: StageGroup[]): EventGroup<ColorBox>[] {
	const byPlace = groupsByPlace(groups);
	const events = byPlace.flatMap((targets, place) => {
		const own = cues.filter((cue) => cue.place === place);
		return own.flatMap((cue, index) => {
			const next = own[index + 1];
			let nextBeat = Infinity;
			if (next !== undefined) {
				nextBeat = next.beat;
			}
			return targets.map(({ id }) => ({
				beat: cue.beat,
				group: id,
				boxes: [boxOfCue(cue, nextBeat)]
			}));
		});
	});
	return events.sort((first, second) => first.beat - second.beat);
}

function carried(beatmap: Beatmap, from: string, to: string): Beatmap {
	const [old, next] = [stageInfo(from), stageInfo(to)];
	let cues = cuesOfEvents(beatmap.basicEvents);
	if (old.lighting === 'groups') {
		cues = cuesOfGroups(beatmap.colorGroups, old.groups);
	}
	const empty = { basicEvents: [], colorGroups: [], rotationGroups: [], translationGroups: [] };
	if (next.lighting === 'groups') {
		return { ...beatmap, ...empty, colorGroups: groupsOfCues(cues, next.groups) };
	}
	return { ...beatmap, ...empty, basicEvents: eventsOfCues(cues) };
}

/** Whether lights made for one stage show as they should on the other. All classic stages understand the same. */
export function lightsFit(from: string, to: string): boolean {
	return (
		from === to || (stageInfo(from).lighting === 'events' && stageInfo(to).lighting === 'events')
	);
}

/** All difficulties, or those that are meant, with their lights turned into ones for the stage `to`. */
export function withCarriedLights(
	level: Level,
	from: string,
	to: string,
	isMeant: (difficulty: Difficulty) => boolean = () => true
): Level {
	if (lightsFit(from, to)) {
		return level;
	}
	const difficulties = level.difficulties.map((difficulty) => {
		if (!isMeant(difficulty)) {
			return difficulty;
		}
		return { ...difficulty, beatmap: carried(difficulty.beatmap, from, to) };
	});
	return { ...level, difficulties };
}
