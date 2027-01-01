/** The lighting tracks of a stage, the events on them, and new events. */
import type {
	Beatmap,
	BasicEvent,
	ColorBox,
	ColorStep,
	EventGroup,
	LevelObject
} from '#lib/level/index.ts';
import type { LightName } from '#lib/preview/lights/highlightedLights.ts';
import { stageInfo } from '#lib/preview/stages/catalog.ts';
import type { ListName } from './operations';

export type Track =
	| { kind: 'light' | 'value'; name: string; type: number }
	| { kind: 'boost'; name: string }
	| { kind: 'group'; name: string; group: number };

/** 0 and 1 are the stage's two colours, 2 is white. */
export type LightColor = 0 | 1 | 2;
export type LightStyle = 'on' | 'flash' | 'fade' | 'transition' | 'off';

export interface LightBrush {
	color: LightColor;
	style: LightStyle;
	brightness: number;
}

const eventTracks: Track[] = [
	{ kind: 'light', name: 'Back lights', type: 0 },
	{ kind: 'light', name: 'Ring lights', type: 1 },
	{ kind: 'light', name: 'Left lasers', type: 2 },
	{ kind: 'light', name: 'Right lasers', type: 3 },
	{ kind: 'light', name: 'Centre lights', type: 4 },
	{ kind: 'value', name: 'Ring spin', type: 8 },
	{ kind: 'value', name: 'Ring zoom', type: 9 },
	{ kind: 'value', name: 'Left laser speed', type: 12 },
	{ kind: 'value', name: 'Right laser speed', type: 13 },
	{ kind: 'boost', name: 'Second colours' }
];

export function tracksOf(environmentName: string): Track[] {
	const stage = stageInfo(environmentName);
	if (stage.lighting === 'events') {
		return eventTracks;
	}
	const groups: Track[] = stage.groups
		.filter((group) => group.colors)
		.map((group) => ({ kind: 'group', name: group.name, group: group.id }));
	return [...groups, { kind: 'boost', name: 'Second colours' }];
}

/** The lights that ring and laser tracks move, by the type of the track's events. */
const lightsMovedBy = new Map([
	[8, 1],
	[9, 1],
	[12, 2],
	[13, 3]
]);

/** The lights to point out for a track. The second colours are about all of them, so about none. */
export function highlightOf(track: Track | undefined): LightName | undefined {
	if (track === undefined || track.kind === 'boost') {
		return undefined;
	}
	if (track.kind === 'group') {
		return { group: track.group };
	}
	return { event: lightsMovedBy.get(track.type) ?? track.type };
}

export function listOfTrack(track: Track): ListName {
	if (track.kind === 'group') {
		return 'colorGroups';
	}
	if (track.kind === 'boost') {
		return 'boostEvents';
	}
	return 'basicEvents';
}

/** The events of every track, in the order of the tracks. */
export function trackEvents(beatmap: Beatmap, tracks: Track[]): LevelObject[][] {
	const byType = new Map<number, BasicEvent[]>();
	for (const event of beatmap.basicEvents) {
		const list = byType.get(event.type);
		if (list === undefined) {
			byType.set(event.type, [event]);
			continue;
		}
		list.push(event);
	}
	const byGroup = new Map<number, EventGroup<ColorBox>[]>();
	for (const group of beatmap.colorGroups) {
		const list = byGroup.get(group.group);
		if (list === undefined) {
			byGroup.set(group.group, [group]);
			continue;
		}
		list.push(group);
	}
	return tracks.map((track) => {
		if (track.kind === 'boost') {
			return beatmap.boostEvents;
		}
		if (track.kind === 'group') {
			return byGroup.get(track.group) || [];
		}
		return byType.get(track.type) || [];
	});
}

// The game's values: four per colour, in the order blue, red, white.
const colorBases = [4, 0, 8];
const styleOffsets = { on: 1, flash: 2, fade: 3, transition: 4 };

export function eventValue(color: LightColor, style: LightStyle): number {
	if (style === 'off') {
		return 0;
	}
	return colorBases[color] + styleOffsets[style];
}

export function brushOfValue(value: number): { color: LightColor; style: LightStyle } {
	if (value === 0) {
		return { color: 0, style: 'off' };
	}
	const colors: LightColor[] = [1, 0, 2];
	const styles: LightStyle[] = ['on', 'flash', 'fade', 'transition'];
	return { color: colors[Math.floor((value - 1) / 4)], style: styles[(value - 1) % 4] };
}

const lightTypes = new Set([0, 1, 2, 3, 4]);

/** Whether it lights lamps, unlike those that turn rings or lasers. */
export function isLightEvent(event: BasicEvent): boolean {
	return lightTypes.has(event.type);
}

/** The brush that makes such an event. */
export function lookOfEvent(event: BasicEvent): LightBrush {
	return { ...brushOfValue(event.value), brightness: event.floatValue };
}

/** The brush that comes closest to what the group's first lamps do. */
export function lookOfGroup(group: EventGroup<ColorBox>): LightBrush | undefined {
	const [first, second] = group.boxes.flatMap((box) => box.steps.slice(0, 2));
	if (first === undefined) {
		return undefined;
	}
	const look = { color: first.color as LightColor, brightness: first.brightness };
	if (second === undefined || second.beat <= first.beat) {
		return { ...look, style: styleOfStep(first) };
	}
	if (second.brightness === 0) {
		return { ...look, style: 'fade', brightness: first.brightness / flashBrightness };
	}
	return { ...look, style: 'flash', brightness: second.brightness };
}

function styleOfStep(step: ColorStep): LightStyle {
	if (step.transition > 0) {
		return 'transition';
	}
	if (step.brightness === 0) {
		return 'off';
	}
	return 'on';
}

const flashBeats = 0.25;
const fadeBeats = 1;
const flashBrightness = 1.6;

export function colorStep(
	beat: number,
	color: number,
	brightness: number,
	transition = 0
): ColorStep {
	const strobe = { strobeFrequency: 0, strobeBrightness: 0, strobeFade: 0 };
	return { beat, transition, color, brightness, ...strobe };
}

export function stepsOfBrush({ color, style, brightness }: LightBrush): ColorStep[] {
	if (style === 'off') {
		return [colorStep(0, color, 0)];
	}
	if (style === 'flash') {
		return [
			colorStep(0, color, brightness * flashBrightness),
			colorStep(flashBeats, color, brightness, 1)
		];
	}
	if (style === 'fade') {
		return [colorStep(0, color, brightness * flashBrightness), colorStep(fadeBeats, color, 0, 1)];
	}
	if (style === 'transition') {
		return [colorStep(0, color, brightness, 1)];
	}
	return [colorStep(0, color, brightness)];
}

/** A box over all lamps of a group. */
export function colorBox(steps: ColorStep[], beatDistribution = 0): ColorBox {
	return {
		filter: {
			type: 1,
			param0: 1,
			param1: 0,
			reversed: 0,
			chunks: 0,
			randomType: 0,
			seed: 0,
			limit: 0,
			limitAffects: 0
		},
		beatDistribution,
		beatDistributionType: 1,
		valueDistribution: 0,
		valueDistributionType: 1,
		affectsFirst: 0,
		easing: 0,
		steps
	};
}

export function newEvent(
	track: Track,
	beat: number,
	brush: LightBrush,
	value: number
): LevelObject {
	if (track.kind === 'boost') {
		return { beat, on: brush.color === 1 } as LevelObject;
	}
	if (track.kind === 'group') {
		return { beat, group: track.group, boxes: [colorBox(stepsOfBrush(brush))] } as LevelObject;
	}
	if (track.kind === 'value') {
		return { beat, type: track.type, value, floatValue: 1 } as LevelObject;
	}
	const floatValue = brush.brightness;
	return {
		beat,
		type: track.type,
		value: eventValue(brush.color, brush.style),
		floatValue
	} as LevelObject;
}

/** The event with the brush's colour, style and brightness. */
export function painted(
	event: LevelObject,
	name: ListName,
	brush: Partial<LightBrush>
): LevelObject {
	if (name === 'basicEvents') {
		return paintedBasic(event as BasicEvent, brush);
	}
	if (name === 'colorGroups') {
		return paintedGroup(event as EventGroup<ColorBox>, brush);
	}
	return event;
}

function paintedBasic(event: BasicEvent, brush: Partial<LightBrush>): BasicEvent {
	if (!isLightEvent(event)) {
		return event;
	}
	const current = brushOfValue(event.value);
	const next = { ...current, ...brush };
	let floatValue = event.floatValue;
	if (brush.brightness !== undefined) {
		floatValue = brush.brightness;
	}
	return { ...event, value: eventValue(next.color, next.style), floatValue };
}

function paintedGroup(
	group: EventGroup<ColorBox>,
	brush: Partial<LightBrush>
): EventGroup<ColorBox> {
	const [firstStep] = group.boxes.flatMap((box) => box.steps);
	if (brush.style !== undefined) {
		const full = { color: firstStep.color as LightColor, brightness: 1, ...brush };
		return { ...group, boxes: [colorBox(stepsOfBrush(full as LightBrush))] };
	}
	const shownBrightness = lookOfGroup(group)?.brightness || 0;
	const boxes = group.boxes.map((box) => ({
		...box,
		steps: box.steps.map((step) => paintedStep(step, brush, shownBrightness))
	}));
	return { ...group, boxes };
}

/** Brightness keeps the steps' share of the one that is shown, so fades stay fades. */
function paintedStep(
	step: ColorStep,
	brush: Partial<LightBrush>,
	shownBrightness: number
): ColorStep {
	const next = { ...step };
	if (brush.color !== undefined) {
		next.color = brush.color;
	}
	if (brush.brightness === undefined) {
		return next;
	}
	let share = 1;
	if (shownBrightness > 0) {
		share = step.brightness / shownBrightness;
	}
	next.brightness = brush.brightness * share;
	return next;
}
