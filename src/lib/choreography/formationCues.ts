/** What a formation does in the song: the choices for its stretches as cues. */
import type { Cue, NumberPoint, Triple, TriplePoint } from '#lib/elements/model.ts';
import type { PlacedFormation } from './formationPlace';
import type { NetworkHeader } from './showNetwork';
import { stretchBeats } from './songMeasures';
import type { Act, Choices } from './showWriter';

interface Room {
	header: NetworkHeader;
	placed: PlacedFormation;
	beatsPerMinute: number;
	/** From 0 to 1, for figures so dense that their glow would hide the notes. */
	dimming: number;
	/** Leaves out the movement. */
	isStill: boolean;
	/** The place of the layer the cues are for. */
	position: Triple;
	rotation: Triple;
	scale: Triple;
}

/** The one movement of a formation from when it appears until it is dark again. */
interface Movement {
	name: string;
	/** In a beat for what turns or travels, else a factor. */
	size: number;
	isBackwards: boolean;
	beat: number;
	duration: number;
	seconds: number;
}

const brightnesses = [0.6, 0.8, 1, 1.2, 1.4, 1.6];
/** For each choice of a colour. */
export const formationColors = ['white', 'left', 'right', 'right', 'white'];
/** The share of its brightness that a breathing formation keeps. */
const breathRest = 0.6;
const [riseBeats, fallBeats] = [2, 2];
const shortestBreathSeconds = 1.6;
const longestWave = 4;
const beatsPerOffset = 2;
/** Degrees and metres in a second. Faster, the room itself seems to move, which makes players sick. */
const [fastestTurn, fastestFlow] = [6, 4];
/** Degrees in all. Rings look the same however far they turn, but anything else would end up elsewhere. */
const farthestTurn = 45;
/** The share of its distance that something drifts in a second, and in all. */
const [fastestDrift, farthestDrift] = [0.02, 0.25];
/** By how much something grows in a second, and in all. */
const [fastestSpread, mostSpread] = [0.05, 1.8];
/** Choices from here on are the same amounts again, the other way round. */
const amountCount = 6;
const directions: Record<string, Triple> = {
	near: [0, 0, 1],
	away: [0, 0, -1],
	rise: [0, 1, 0],
	fall: [0, -1, 0],
	side: [1, 0, 0]
};

function copiesOf({ placed }: Room): number {
	return Math.max(1, placed.arrangement.count);
}

/** From copy to copy, so that the light runs through all of them in the chosen time. */
function delayOf(room: Room, choices: Choices): number {
	if (room.placed.arrangement.type === 'single') {
		return 0;
	}
	const whole = room.header.tables.stagger[choices.stagger];
	const beats = Math.min(longestWave, Math.max(-longestWave, whole));
	return rounded(beats / Math.max(1, copiesOf(room) - 1));
}

function rounded(value: number): number {
	return Math.round(value * 1000) / 1000;
}

function periodOf({ header, beatsPerMinute }: Room, choices: Choices): number {
	let period = header.tables.periods[choices.period];
	while ((period * 60) / beatsPerMinute < shortestBreathSeconds) {
		period *= 2;
	}
	return Math.min(period, stretchBeats);
}

/** Swells after it has risen. A period too long for the rest of the stretch leaves it steady. */
function breathingCues(room: Room, { choices, stretch }: Act, full: number): Cue[] {
	const beat = stretch * stretchBeats;
	const period = periodOf(room, choices);
	const rise: Cue = { beat, brightness: full, duration: riseBeats, easing: 'inOutSine' };
	const runs = Math.floor((stretchBeats - riseBeats) / period);
	if (runs === 0) {
		return [rise];
	}
	const path: NumberPoint[] = [
		[0, full],
		[period / 2, rounded(full * breathRest), 'inOutSine'],
		[period, full, 'inOutSine']
	];
	return [rise, { beat: beat + riseBeats, brightness: path, duration: period, repeat: runs - 1 }];
}

/** The light never jumps, because blinking is hard on the eyes. */
function lightCues(room: Room, act: Act): Cue[] {
	const { choices, stretch } = act;
	const beat = stretch * stretchBeats;
	const full = rounded(brightnesses[choices.peak] * room.dimming);
	const rise: Cue = { beat, brightness: full, duration: riseBeats, easing: 'inOutSine' };
	switch (room.header.names.lights[choices.light]) {
		case 'pulse':
			return breathingCues(room, act, full);
		case 'cutIn':
			return [{ ...rise, beat: beat + choices.offset * beatsPerOffset }];
		case 'fadeIn':
			return [{ ...rise, duration: stretchBeats }];
		case 'fadeOut':
			return [
				rise,
				{ ...rise, beat: beat + riseBeats, brightness: 0, duration: stretchBeats - riseBeats }
			];
		default:
			return [rise];
	}
}

/** Acts that follow each other without a pause, between which the formation goes dark. */
function appearancesOf(acts: Act[]): Act[][] {
	const appearances: Act[][] = [];
	acts.forEach((act, index) => {
		if (index === 0 || acts[index - 1].stretch + 1 !== act.stretch) {
			appearances.push([]);
		}
		appearances[appearances.length - 1].push(act);
	});
	return appearances;
}

/** What the network chose for the most stretches, the earlier choice if several are even. */
function mostChosen(acts: Act[]): Choices {
	const countOf = ({ choices }: Act) =>
		acts.filter((other) => other.choices.move === choices.move).length;
	const counts = acts.map(countOf);
	return acts[counts.indexOf(Math.max(...counts))].choices;
}

function movementOf(room: Room, acts: Act[]): Movement | undefined {
	const { header, beatsPerMinute, isStill } = room;
	const { move, amount } = mostChosen(acts);
	const name = header.names.moves[move];
	if (isStill || name === 'still') {
		return undefined;
	}
	const duration = acts.length * stretchBeats + fallBeats;
	return {
		name,
		size: header.amounts[name][amount % amountCount],
		isBackwards: amount >= amountCount,
		beat: acts[0].stretch * stretchBeats,
		duration,
		seconds: (duration * 60) / beatsPerMinute
	};
}

function movedBy(place: Triple, direction: Triple, metres: number): Triple {
	return place.map((value, axis) => rounded(value + direction[axis] * metres)) as Triple;
}

/** At one speed, so that nothing swings: it is under way when it appears and still is when it fades. */
function pathTo(from: Triple, to: Triple, duration: number): TriplePoint[] {
	return [
		[0, ...from],
		[duration, ...to]
	];
}

function numberPathTo(from: number, to: number, duration: number): NumberPoint[] {
	return [
		[0, from],
		[duration, to]
	];
}

/** Goes on by whole copies, so that a row into the distance seems to flow towards the player without an end. */
function flowCue({ placed, position, beatsPerMinute }: Room, movement: Movement): Cue {
	const { beat, size, duration } = movement;
	const step = Math.hypot(...placed.arrangement.spacing);
	const fastest = (fastestFlow * 60) / beatsPerMinute;
	const beats = step / Math.min(fastest, Math.max(size, 0.1));
	const run = Math.min(stretchBeats, Math.max(1, 2 ** Math.ceil(Math.log2(beats))));
	const path = pathTo(position, movedBy(position, directions.near, step), run);
	return { beat, position: path, repeat: Math.ceil(duration / run) - 1 };
}

function driftCue({ placed, position }: Room, movement: Movement): Cue {
	const { name, beat, size, duration, seconds } = movement;
	const share = Math.min(farthestDrift, fastestDrift * seconds);
	const metres = Math.min(share * placed.distance, size * duration);
	const [from, to] = [-metres / 2, metres / 2].map((way) =>
		movedBy(position, directions[name], way)
	);
	return { beat, position: pathTo(from, to, duration) };
}

function turnCue(room: Room, movement: Movement): Cue {
	const { placed, rotation } = room;
	const { beat, size, isBackwards, duration, seconds } = movement;
	const { type, twist } = placed.arrangement;
	let degrees = Math.min(size * duration, fastestTurn * seconds);
	if (type !== 'ring') {
		degrees = Math.min(degrees, farthestTurn);
	}
	if (isBackwards) {
		degrees = -degrees;
	}
	if (type === 'row') {
		const half = degrees / copiesOf(room) / 2;
		return { beat, twist: numberPathTo(rounded(twist - half), rounded(twist + half), duration) };
	}
	const [x, y, z] = rotation;
	const [from, to] = [z - degrees / 2, z + degrees / 2].map(rounded);
	return { beat, rotation: pathTo([x, y, from], [x, y, to], duration) };
}

function spreadCue({ placed, scale }: Room, movement: Movement): Cue {
	const { name, beat, size, duration, seconds } = movement;
	const { type, radius, spacing } = placed.arrangement;
	let factor = Math.min(mostSpread, size, 1 + fastestSpread * seconds);
	if (name === 'close' || name === 'shrink') {
		factor = 1 / factor;
	}
	const isApart = name === 'open' || name === 'close';
	if (type === 'ring' && isApart) {
		return { beat, radius: numberPathTo(radius, rounded(radius * factor), duration) };
	}
	if (type === 'row' && isApart) {
		const other = spacing.map((value) => rounded(value * factor)) as Triple;
		return { beat, spacing: pathTo(spacing, other, duration) };
	}
	const [x, y, z] = scale;
	return { beat, scale: pathTo(scale, [x, rounded(y * factor), z], duration) };
}

function movementCue(room: Room, movement: Movement): Cue {
	const { name } = movement;
	const { type, spacing } = room.placed.arrangement;
	const isIntoDistance = type === 'row' && Math.abs(spacing[2]) > 0.8 * Math.hypot(...spacing);
	if (isIntoDistance && (name === 'near' || name === 'away')) {
		return flowCue(room, movement);
	}
	if (name in directions) {
		return driftCue(room, movement);
	}
	if (name === 'spin' || name === 'turn') {
		return turnCue(room, movement);
	}
	return spreadCue(room, movement);
}

/** The light of one stretch; `late` is how long after the first layer this one follows. */
function actCues(room: Room, act: Act, late: number): Cue[] {
	const delay = delayOf(room, act.choices);
	return lightCues(room, act).map((cue, index) => {
		const timed: Cue = { ...cue, beat: rounded(cue.beat + late) };
		if (index === 0) {
			timed.color = formationColors[act.choices.colour];
		}
		if (delay !== 0) {
			timed.delay = delay;
		}
		return timed;
	});
}

/** Everything one layer of a formation does; layers further away follow with the delay. */
export function formationCues(room: Room, acts: Act[], layer: number, layers: number): Cue[] {
	const cues = appearancesOf(acts).flatMap((appearance) => {
		const lights = appearance.flatMap((act) => {
			const wave = Math.abs(room.header.tables.stagger[act.choices.stagger]);
			return actCues(room, act, (Math.min(longestWave, wave) * layer) / Math.max(1, layers));
		});
		const beat = (appearance[appearance.length - 1].stretch + 1) * stretchBeats;
		lights.push({ beat, brightness: 0, duration: fallBeats, easing: 'inOutSine' });
		const movement = movementOf(room, appearance);
		if (movement !== undefined) {
			lights.push(movementCue(room, movement));
		}
		return lights;
	});
	return cues.toSorted((first, second) => first.beat - second.beat);
}
