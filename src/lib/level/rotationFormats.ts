/** Turns of the player as other versions of the format, and earlier ones of this site, have them. */
import { decodeFields, rotationEventFields } from './fields';
import { isObject, numberOr, objectList, type JsonObject } from './json';
import { isRotating, normalizedDegrees } from './laneRotations';
import type { BasicEvent, Beatmap, Difficulty, RotationEvent } from './model';

// Version 2 has them among the events.
const earlyType = 14;
const lateType = 15;
/** Degrees by the value of such an event. */
const degreesOfValue = [-60, -45, -30, -15, 15, 30, 45, 60];
// The mod Mapping Extensions has a value for each degree from -360 to 360.
const preciseValues = { first: 1000, straight: 1360, last: 1720 };

export function isTurnType(type: number): boolean {
	return type === earlyType || type === lateType;
}

function degreesOf(value: number): number {
	const { first, straight, last } = preciseValues;
	if (value >= first && value <= last) {
		return value - straight;
	}
	return degreesOfValue[value] || 0;
}

export function turnOfEvent({ beat, type, value }: Omit<BasicEvent, 'floatValue'>): RotationEvent {
	return { beat, late: Number(type === lateType), degrees: degreesOf(value) };
}

interface Side {
	beat: number;
	rotation: number;
}

/** Version 4 has a rotation in every object, and in both ends of arcs and chains. */
function sidesIn(file: JsonObject): Side[] {
	const sides = (key: string, beatKey: string, rotationKey: string) =>
		objectList(file[key], key).map((item) => ({
			beat: numberOr(item[beatKey], 0),
			rotation: numberOr(item[rotationKey], 0)
		}));
	return [
		...['colorNotes', 'bombNotes', 'obstacles'].flatMap((key) => sides(key, 'b', 'r')),
		...['arcs', 'chains'].flatMap((key) => [...sides(key, 'hb', 'hr'), ...sides(key, 'tb', 'tr')])
	];
}

/** The side most objects of one beat come from, since version 3 can only have one for all of them. */
function usualRotation(rotations: number[]): number {
	const counts = new Map<number, number>();
	for (const rotation of rotations) {
		counts.set(rotation, (counts.get(rotation) || 0) + 1);
	}
	const most = Math.max(...counts.values());
	return rotations.find((rotation) => counts.get(rotation) === most) as number;
}

function turnsBetween(sides: Side[]): JsonObject[] {
	const byBeat = Map.groupBy(sides, ({ beat }) => beat);
	let rotation = 0;
	return [...byBeat.keys()]
		.sort((first, second) => first - second)
		.flatMap((beat) => {
			const rotations = (byBeat.get(beat) as Side[]).map((side) => side.rotation);
			const next = usualRotation(rotations);
			const degrees = normalizedDegrees(next - rotation);
			rotation = next;
			if (degrees === 0) {
				return [];
			}
			return [{ b: beat, e: 0, r: degrees }];
		});
}

function spawnRotationsIn(file: JsonObject): JsonObject[] {
	const data = objectList(file.spawnRotationsData, 'spawnRotationsData');
	return objectList(file.spawnRotations, 'spawnRotations').map((event) => {
		const { t: late, r: degrees } = data[numberOr(event.i, 0)] || {};
		return { b: event.b, e: late, r: degrees };
	});
}

/** In the custom data of a version 4 difficulty that this site wrote: the turns as version 3 has them. */
export const turnsKey = 'autoChartTurns';

/** The turns of a version 4 file as version 3 has them. */
export function turnsOfV4(file: JsonObject): JsonObject[] {
	if (isObject(file.customData) && file.customData[turnsKey] !== undefined) {
		return objectList(file.customData[turnsKey], turnsKey);
	}
	const sides = sidesIn(file);
	if (sides.every(({ rotation }) => rotation === 0)) {
		return spawnRotationsIn(file);
	}
	return turnsBetween(sides);
}

/** Before this site knew turns, it kept those of version 3 files as an unknown field. */
export function unknownTurns({ rotationEvents }: Record<string, unknown>): RotationEvent[] {
	if (!Array.isArray(rotationEvents)) {
		return [];
	}
	return rotationEvents
		.filter(isObject)
		.map((event) => decodeFields<RotationEvent>(event, rotationEventFields));
}

function withKnownTurns(beatmap: Partial<Beatmap>): Beatmap {
	if (beatmap.rotationEvents !== undefined) {
		return beatmap as Beatmap;
	}
	const { rotationEvents, ...unknown } = beatmap.unknown || {};
	return { ...beatmap, unknown, rotationEvents: unknownTurns({ rotationEvents }) } as Beatmap;
}

/** Takes up the turns in a difficulty from before this site knew them. Those of version 2 files were lights then. */
export function withEarlierTurns(difficulty: Difficulty): Difficulty {
	const beatmap = withKnownTurns(difficulty.beatmap);
	const turns = beatmap.basicEvents.filter(({ type }) => isTurnType(type));
	if (!isRotating(difficulty) || beatmap.rotationEvents.length > 0 || turns.length === 0) {
		return { ...difficulty, beatmap };
	}
	const basicEvents = beatmap.basicEvents.filter(({ type }) => !isTurnType(type));
	return {
		...difficulty,
		beatmap: { ...beatmap, basicEvents, rotationEvents: turns.map(turnOfEvent) }
	};
}
