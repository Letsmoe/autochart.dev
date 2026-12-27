/** Changing what a cue goes to, whether that is a single value or a path. */
import {
	isPath,
	pointsOf,
	type ColorPoint,
	type ColorValue,
	type Cue,
	type CueTargets,
	type ElementShow,
	type NumberPoint,
	type NumberValue,
	type Triple,
	type TriplePoint,
	type TripleValue
} from './model';

type Paths = ElementShow['paths'];

/** A path that was named becomes the cue's own, because others may use it as well. */
export function changedTriples(
	value: TripleValue,
	paths: Paths,
	change: (value: Triple) => Triple
): TripleValue {
	if (!isPath(value)) {
		return change(value);
	}
	return (pointsOf(value, paths) as TriplePoint[]).map((point): TriplePoint => {
		const [time, x, y, z, ...way] = point;
		return [time, ...change([x, y, z]), ...way];
	});
}

export function changedNumbers(
	value: NumberValue,
	paths: Paths,
	change: (value: number) => number
): NumberValue {
	if (!isPath(value)) {
		return change(value);
	}
	return (pointsOf(value, paths) as NumberPoint[]).map((point): NumberPoint => {
		const [time, number, ...way] = point;
		return [time, change(number), ...way];
	});
}

export function changedColors(
	value: ColorValue,
	paths: Paths,
	change: (value: string | string[]) => string | string[]
): ColorValue {
	if (!isPath(value)) {
		return change(value);
	}
	return (pointsOf(value, paths) as ColorPoint[]).map((point): ColorPoint => {
		const [time, color, ...way] = point;
		return [time, change(color), ...way];
	});
}

/** The colours a cue leaves behind. */
export function lastColor(value: ColorValue, paths: Paths): string | string[] {
	if (!isPath(value)) {
		return value;
	}
	return (pointsOf(value, paths) as ColorPoint[])[pointsOf(value, paths).length - 1][1];
}

/** The number a cue leaves behind. */
export function lastNumber(value: NumberValue, paths: Paths): number {
	if (!isPath(value)) {
		return value;
	}
	return (pointsOf(value, paths) as NumberPoint[])[pointsOf(value, paths).length - 1][1];
}

/** The cue with every one of these values changed, whatever they are. Others stay as they are. */
export function withChangedTriples(
	cue: Cue,
	name: 'position' | 'rotation' | 'scale' | 'spacing',
	paths: Paths,
	change: (value: Triple) => Triple
): Cue {
	const value: CueTargets['position'] | undefined = cue[name];
	if (value === undefined) {
		return cue;
	}
	return { ...cue, [name]: changedTriples(value, paths, change) };
}

export function withChangedNumbers(
	cue: Cue,
	name: 'brightness' | 'glow' | 'twist' | 'radius' | 'degrees',
	paths: Paths,
	change: (value: number) => number
): Cue {
	const value: CueTargets['brightness'] | undefined = cue[name];
	if (value === undefined) {
		return cue;
	}
	return { ...cue, [name]: changedNumbers(value, paths, change) };
}
