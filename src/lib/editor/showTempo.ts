/** Light shows on another beat grid. */
import {
	cueTargetNames,
	isGroup,
	isNamedPath,
	stageTargets,
	type AnyPath,
	type ElementShow,
	type Member,
	type Thing
} from '#lib/elements/model.ts';
import type { AnyCue } from './cueEditing';

type Convert = (beat: number) => number;
type Paths = ElementShow['paths'];

const targetNames: readonly string[] = [...cueTargetNames, ...stageTargets];

function retimedPoints(points: AnyPath, beat: number, convert: Convert): AnyPath {
	const start = convert(beat);
	return (points as AnyPath[number][]).map((point) => {
		const [time, ...rest] = point;
		return [convert(beat + time) - start, ...rest];
	}) as AnyPath;
}

function isPoints(value: unknown): value is AnyPath {
	return Array.isArray(value) && Array.isArray(value[0]);
}

/** Named paths keep their name. Only a cue in another tempo than the first one with it gets points of its own. */
class CueTimes {
	readonly paths: Paths = {};

	constructor(
		private readonly oldPaths: Paths,
		private readonly convert: Convert
	) {}

	private retimedValue(value: unknown, beat: number): unknown {
		if (isPoints(value)) {
			return retimedPoints(value, beat, this.convert);
		}
		if (!isNamedPath(value)) {
			return value;
		}
		const points = retimedPoints(this.oldPaths[value.path], beat, this.convert);
		this.paths[value.path] ||= points;
		if (JSON.stringify(this.paths[value.path]) === JSON.stringify(points)) {
			return value;
		}
		return points;
	}

	retimed<Timed extends AnyCue>(cue: Timed): Timed {
		const beat = this.convert(cue.beat);
		const length = (beats: number) => this.convert(cue.beat + beats) - beat;
		const next = { ...cue, beat };
		if (next.duration !== undefined) {
			next.duration = length(next.duration);
		}
		if ('delay' in next && next.delay !== undefined) {
			Object.assign(next, { delay: Math.sign(next.delay) * length(Math.abs(next.delay)) });
		}
		for (const [name, value] of Object.entries(cue)) {
			if (targetNames.includes(name)) {
				Object.assign(next, { [name]: this.retimedValue(value, cue.beat) });
			}
		}
		return next;
	}
}

function retimedMember(member: Member, convert: Convert): Member {
	if (typeof member === 'string') {
		return member;
	}
	const next = { ...member };
	if (next.from !== undefined) {
		next.from = convert(next.from);
	}
	if (next.to !== undefined) {
		next.to = convert(next.to);
	}
	return next;
}

function retimedThing<Kind extends Thing>(thing: Kind, times: CueTimes, convert: Convert): Kind {
	const next = { ...thing };
	if (next.cues !== undefined) {
		next.cues = next.cues.map((cue) => times.retimed(cue));
	}
	if (isGroup(next)) {
		next.members = next.members.map((member) => retimedMember(member, convert));
	}
	return next;
}

/** The show with everything at the beat that `convert` gives for its old one. */
export function retimedShow(show: ElementShow, convert: Convert): ElementShow {
	const times = new CueTimes(show.paths, convert);
	const elements = show.elements.map((element) => retimedThing(element, times, convert));
	const groups = show.groups.map((group) => retimedThing(group, times, convert));
	const stage = show.stage.map((cue) => times.retimed(cue));
	return { elements, groups, stage, paths: times.paths };
}
