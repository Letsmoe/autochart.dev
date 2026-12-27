/** How long cues take. */
import { memberRanks } from './memberOrder';
import {
	copiesOnOneSide,
	cueTargetNames,
	isGroup,
	isPath,
	pointsOf,
	stageTargets,
	type Cue,
	type CueTargets,
	type ElementShow,
	type StageCue,
	type StageTargets,
	type Thing
} from './model';

const targetNames = [...cueTargetNames, ...stageTargets];

function longestPath(cue: Cue | StageCue, paths: ElementShow['paths']): number {
	const values = targetNames.map(
		(name) =>
			(cue as Partial<CueTargets & StageTargets>)[name] as CueTargets['position'] | undefined
	);
	const ends = values.map((value) => {
		if (value === undefined || !isPath(value)) {
			return 0;
		}
		return Number(pointsOf(value, paths).at(-1)?.[0]);
	});
	return Math.max(...ends);
}

/** Beats from the beginning of a cue until its last run is over, for a single copy or member. */
export function runningBeats(cue: Cue | StageCue, paths: ElementShow['paths']): number {
	const { duration = longestPath(cue, paths), repeat = 0 } = cue;
	return duration * (repeat + 1);
}

/** How many times a cue's delay is added up until the last copy or member begins. */
export function delaySteps(cue: Cue, thing: Thing, show: ElementShow): number {
	if (!isGroup(thing)) {
		return copiesOnOneSide(thing) - 1;
	}
	if (cue.each !== true || cue.delay === undefined) {
		return 0;
	}
	const things = new Map([...show.elements, ...show.groups].map((other) => [other.id, other]));
	return memberRanks(thing, things).count - 1;
}

/** When the last copy or member has reached what the cue goes to. */
export function endOf(cue: Cue, thing: Thing, show: ElementShow): number {
	const { beat, delay = 0 } = cue;
	let waiting = 0;
	if (delay !== 0) {
		waiting = Math.abs(delay) * delaySteps(cue, thing, show);
	}
	return beat + runningBeats(cue, show.paths) + waiting;
}

/** The first beat at which the show changes and the last one; undefined for one that never does. */
export function changingBeats(show: ElementShow): [number, number] | undefined {
	const things = [...show.elements, ...show.groups];
	let [first, last] = [Infinity, -Infinity];
	for (const thing of things) {
		for (const cue of thing.cues || []) {
			first = Math.min(first, cue.beat);
			last = Math.max(last, endOf(cue, thing, show));
		}
	}
	if (first > last) {
		return undefined;
	}
	return [first, last];
}
