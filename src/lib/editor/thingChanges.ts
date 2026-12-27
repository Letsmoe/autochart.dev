/** Moving, turning and mirroring an element or a group with everything its cues do. */
import {
	arrangementTargets,
	isGroup,
	type Cue,
	type ElementShow,
	type LightElement,
	type Motion,
	type Thing,
	type Triple
} from '#lib/elements/model.ts';
import { withChangedNumbers, withChangedTriples } from '#lib/elements/values.ts';

type Paths = ElementShow['paths'];
type PlaceName = 'position' | 'rotation' | 'scale';

const usual: Record<PlaceName, Triple> = {
	position: [0, 0, 0],
	rotation: [0, 0, 0],
	scale: [1, 1, 1]
};

/** A tiny difference that only calculating makes is left out of the file. */
export function plainNumber(value: number): number {
	return Number(value.toFixed(6)) + 0;
}

function plainTriple(value: Triple): Triple {
	return value.map(plainNumber) as Triple;
}

export function pivotOf(thing: Thing): Triple {
	if (isGroup(thing) && thing.pivot !== undefined) {
		return thing.pivot;
	}
	return usual.position;
}

/** Changes one part of a thing's place, before its first cue and in all of its own cues. */
export function withPlaces(
	thing: Thing,
	name: PlaceName,
	paths: Paths,
	change: (value: Triple) => Triple
): Thing {
	const changePlainly = (value: Triple) => plainTriple(change(value));
	const changed = { ...thing, [name]: changePlainly(thing[name] || usual[name]) };
	if (thing.cues === undefined) {
		return changed;
	}
	const cues = thing.cues.map((cue): Cue => {
		if (cue.each === true) {
			return cue;
		}
		return withChangedTriples(cue, name, paths, changePlainly);
	});
	return { ...changed, cues };
}

export function shifted(thing: Thing, [x, y, z]: Triple, paths: Paths): Thing {
	return withPlaces(thing, 'position', paths, (place) => [
		place[0] + x,
		place[1] + y,
		place[2] + z
	]);
}

/** A point turned around another one, as seen in the picture. */
export function turnedPoint(
	[x, y, z]: Triple,
	[middleX, middleY]: Triple,
	degrees: number
): Triple {
	const angle = (degrees * Math.PI) / 180;
	const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
	const [right, up] = [x - middleX, y - middleY];
	return [middleX + right * cos - up * sin, middleY + right * sin + up * cos, z];
}

/** Everywhere the thing goes, turned around a point. It keeps standing as it did. */
export function orbited(thing: Thing, middle: Triple, degrees: number, paths: Paths): Thing {
	const [x, y, z] = pivotOf(thing);
	return withPlaces(thing, 'position', paths, (place) => {
		const turned = turnedPoint([place[0] + x, place[1] + y, place[2] + z], middle, degrees);
		return [turned[0] - x, turned[1] - y, turned[2] - z];
	});
}

/** Whether all of the thing's rotations are around z only, so that others around z can be added to them. */
export function isUpright(thing: Thing): boolean {
	const [x, y] = thing.rotation || usual.rotation;
	return x === 0 && y === 0 && !(thing.cues || []).some((cue) => cue.rotation !== undefined);
}

function mirroredCue(cue: Cue, paths: Paths): Cue {
	let mirrored = withChangedTriples(cue, 'position', paths, ([x, y, z]) => [-x, y, z]);
	mirrored = withChangedTriples(mirrored, 'rotation', paths, ([x, y, z]) => [x, -y, -z]);
	mirrored = withChangedTriples(mirrored, 'spacing', paths, ([x, y, z]) => [-x, y, z]);
	return withChangedNumbers(mirrored, 'twist', paths, (twist) => -twist);
}

/** What turns or moves the other way round in a mirror. */
function mirroredMotion(motion: Motion): Motion {
	const isTurning = motion.type !== 'float';
	const isAlongX = motion.axis === 'x';
	if (isTurning === isAlongX) {
		return motion;
	}
	return { ...motion, speed: -motion.speed };
}

function withoutNegativeZero(cue: Cue): Cue {
	const clean = { ...cue };
	for (const name of ['position', 'rotation', ...arrangementTargets] as const) {
		const value = clean[name];
		if (Array.isArray(value) && !Array.isArray(value[0])) {
			Object.assign(clean, { [name]: (value as Triple).map((part) => part + 0) });
		}
	}
	return clean;
}

/** The thing as a mirror in the middle of the lane shows it. */
export function mirrored(thing: Thing, paths: Paths): Thing {
	let result: Thing = { ...thing };
	if (thing.position !== undefined) {
		const [x, y, z] = thing.position;
		result.position = [-x + 0, y, z];
	}
	if (thing.rotation !== undefined) {
		const [x, y, z] = thing.rotation;
		result.rotation = [x, -y + 0, -z + 0];
	}
	if (thing.cues !== undefined) {
		result.cues = thing.cues.map((cue) => withoutNegativeZero(mirroredCue(cue, paths)));
	}
	if (thing.motion !== undefined) {
		result.motion = mirroredMotion(thing.motion);
	}
	if (isGroup(result)) {
		const [x, y, z] = pivotOf(result);
		result = { ...result, pivot: [-x + 0, y, z] };
		return result;
	}
	return withMirroredArrangement(result);
}

function withMirroredArrangement(element: LightElement): LightElement {
	const { arrangement } = element;
	if (arrangement === undefined) {
		return element;
	}
	const [x, y, z] = arrangement.spacing;
	return {
		...element,
		arrangement: { ...arrangement, spacing: [-x + 0, y, z], twist: -arrangement.twist + 0 }
	};
}
