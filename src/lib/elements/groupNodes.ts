/** What the groups an element is in make of it together. Elements in the same groups share a node. */
import { motionValue } from './effects';
import { Fields, type GivenCues } from './fields';
import { stillMotion } from './kinds';
import {
	growMatrix,
	shiftMatrix,
	turnMatrix,
	unmoved,
	unmovedMatrix,
	writePlace,
	writeProduct,
	type Matrix
} from './matrices';
import { memberId, type ElementGroup, type ElementShow, type Member, type Motion } from './model';

/** What the rings and lasers of the stage do, in degrees. */
export interface StageTurns {
	ringAngle(ring: number): number;
	laserAngle(side: 'left' | 'right', laser: number): number;
}

export const stillStage: StageTurns = { ringAngle: () => 0, laserAngle: () => 0 };

export interface MotionMoment {
	beat: number;
	/** Nothing moves by itself, and cues take effect at once. */
	isCalm: boolean;
	turns: StageTurns;
}

export function isMoving({ type }: Motion): boolean {
	return type !== 'still';
}

function stageDegrees({ type }: Motion, copy: number, turns: StageTurns): number | undefined {
	if (type === 'rings') {
		return turns.ringAngle(copy);
	}
	if (type === 'leftLasers') {
		return turns.laserAngle('left', copy);
	}
	if (type === 'rightLasers') {
		return turns.laserAngle('right', copy);
	}
	return undefined;
}

/** Moves what the matrix places. `copyShare` is the copy's place among all, from 0 to 1. */
export function moveMatrix(
	matrix: Matrix,
	motion: Motion,
	{ beat, turns }: MotionMoment,
	copy: number,
	copyShare: number
): void {
	const ofStage = stageDegrees(motion, copy, turns);
	if (ofStage !== undefined) {
		turnMatrix(matrix, motion.axis, ofStage);
		return;
	}
	const value = motionValue(motion, beat, copyShare);
	if (motion.type !== 'float') {
		turnMatrix(matrix, motion.axis, value);
		return;
	}
	const along = (axis: string) => value * Number(motion.axis === axis);
	shiftMatrix(matrix, along('x'), along('y'), along('z'));
}

/** From its first beat to before its last one. */
type Span = readonly [number, number];
const always: Span[] = [[-Infinity, Infinity]];

/** Beats in which something is in a group, by the number of the group. */
type Memberships = Map<number, Span[]>;

function spanOf(member: Member): Span {
	if (typeof member === 'string') {
		return always[0];
	}
	const { from = -Infinity, to = Infinity } = member;
	return [from, to];
}

function within(spans: Span[], [from, to]: Span): Span[] {
	if (from === -Infinity && to === Infinity) {
		return spans;
	}
	return spans
		.map(([begin, end]): Span => [Math.max(begin, from), Math.min(end, to)])
		.filter(([begin, end]) => begin < end);
}

function addSpans(memberships: Memberships, group: number, spans: Span[]): void {
	const known = memberships.get(group);
	if (known === always || spans.length === 0) {
		return;
	}
	if (known === undefined || spans === always) {
		memberships.set(group, spans);
		return;
	}
	memberships.set(group, [...known, ...spans]);
}

/** For everything that is in a group, all groups it is in, directly or through others. */
function membershipsOf(groups: ElementGroup[]): Map<string, Memberships> {
	const all = new Map<string, Memberships>();
	for (let index = groups.length - 1; index >= 0; index--) {
		const above = all.get(groups[index].id);
		for (const member of groups[index].members) {
			const span = spanOf(member);
			const own = all.get(memberId(member)) || new Map<number, Span[]>();
			all.set(memberId(member), own);
			addSpans(own, index, within(always, span));
			above?.forEach((spans, group) => addSpans(own, group, within(spans, span)));
		}
	}
	return all;
}

/** A group with what its own cues make of it. */
class MovingGroup {
	readonly matrix: Matrix = unmovedMatrix();
	version = 0;
	private placeVersion = 0;
	readonly fields: Fields;
	private readonly motion: Motion;

	constructor(
		private readonly group: ElementGroup,
		given: GivenCues[],
		paths: ElementShow['paths']
	) {
		this.fields = new Fields(group, 0, given, paths);
		const { motion = stillMotion } = group;
		this.motion = motion;
	}

	update(moment: MotionMoment): void {
		const { place, light } = this.fields;
		place.update(moment.beat, moment.isCalm);
		light.update(moment.beat, false);
		const isMovingNow = isMoving(this.motion);
		if (isMovingNow || place.version !== this.placeVersion) {
			this.placeVersion = place.version;
			this.version++;
			this.settle(moment);
		}
	}

	private settle(moment: MotionMoment): void {
		const { fields, matrix } = this;
		const [x, y, z] = this.group.pivot || [0, 0, 0];
		writePlace(matrix, fields.lane('position').now, fields.lane('rotation').now);
		matrix[9] += x;
		matrix[10] += y;
		matrix[11] += z;
		if (isMoving(this.motion) && !moment.isCalm) {
			moveMatrix(matrix, this.motion, moment, 0, 0);
		}
		growMatrix(matrix, fields.lane('scale').now);
		shiftMatrix(matrix, -x, -y, -z);
	}
}

/** One group and everything around it. */
export class GroupNode {
	readonly world: Matrix = unmovedMatrix();
	brightness = 1;
	glow = 1;
	/** Weights of the colour that replaces those of the members. */
	color: Float64Array | undefined;
	/** Whether any of the groups says how bright the members are. */
	saysBrightness = false;
	/** They grow when the place or the light changes. */
	placeVersion = 0;
	lightVersion = 0;
	private isInside = false;
	private seen = [-1, -1, -1, -1];

	constructor(
		private readonly parent: GroupNode | undefined,
		private readonly group: MovingGroup,
		private readonly spans: Span[]
	) {}

	update(beat: number): void {
		const isInside =
			this.spans === always || this.spans.some(([from, to]) => beat >= from && beat < to);
		const seen = [
			this.group.version,
			this.group.fields.light.version,
			this.parent?.placeVersion || 0,
			this.parent?.lightVersion || 0
		];
		const hasSwitched = isInside !== this.isInside;
		this.isInside = isInside;
		if (hasSwitched || seen[0] !== this.seen[0] || seen[2] !== this.seen[2]) {
			this.settlePlace();
		}
		if (hasSwitched || seen[1] !== this.seen[1] || seen[3] !== this.seen[3]) {
			this.settleLight();
		}
		this.seen = seen;
	}

	private settlePlace(): void {
		this.placeVersion++;
		let own = unmoved;
		if (this.isInside) {
			own = this.group.matrix;
		}
		if (this.parent === undefined) {
			this.world.set(own);
			return;
		}
		writeProduct(this.parent.world, own, this.world, 0);
	}

	/** The outermost colour counts, which is that of the last group in the file. */
	private settleLight(): void {
		this.lightVersion++;
		this.brightness = this.parent?.brightness || Number(this.parent === undefined);
		this.glow = this.parent?.glow || Number(this.parent === undefined);
		this.color = this.parent?.color;
		this.saysBrightness = this.parent?.saysBrightness === true;
		if (!this.isInside) {
			return;
		}
		const { fields } = this.group;
		const [brightness, glow, color] = [
			fields.lane('brightness'),
			fields.lane('glow'),
			fields.lane('color')
		];
		this.brightness *= Math.max(0, brightness.now[0]);
		this.glow *= Math.max(0, glow.now[0]);
		this.saysBrightness ||= brightness.isChanging || brightness.now[0] !== 1;
		if (this.color === undefined && color.isSet) {
			this.color = color.now;
		}
	}
}

/** All groups of a show, and a node for every set of groups something is in. */
export class GroupNodes {
	private readonly groups: MovingGroup[];
	private readonly memberships: Map<string, Memberships>;
	private readonly nodes: GroupNode[] = [];
	private readonly byId = new Map<string, GroupNode>();
	private readonly byKey = new Map<string, { node: GroupNode; number: number }>();

	constructor({ groups, paths }: ElementShow, given: Map<string, GivenCues[]>) {
		this.groups = groups.map((group) => new MovingGroup(group, given.get(group.id) || [], paths));
		this.memberships = membershipsOf(groups);
	}

	update(moment: MotionMoment): void {
		this.groups.forEach((group) => group.update(moment));
		// Those around come first
		this.nodes.forEach((node) => node.update(moment.beat));
	}

	/** Undefined for an element that is in no group. */
	nodeOf(id: string): GroupNode | undefined {
		const memberships = this.memberships.get(id);
		if (memberships === undefined) {
			return undefined;
		}
		let node = this.byId.get(id);
		if (node === undefined) {
			node = this.nodeIn(memberships);
			this.byId.set(id, node);
		}
		return node;
	}

	private nodeIn(memberships: Memberships): GroupNode {
		const outermostFirst = [...memberships].sort(([first], [second]) => second - first);
		let node: GroupNode | undefined;
		let number = -1;
		for (const [group, spans] of outermostFirst) {
			({ node, number } = this.inside(node, number, group, spans));
		}
		return node as GroupNode;
	}

	private inside(parent: GroupNode | undefined, number: number, group: number, spans: Span[]) {
		const key = `${number}/${group}/${spans.join(' ')}`;
		let known = this.byKey.get(key);
		if (known === undefined) {
			const node = new GroupNode(parent, this.groups[group], spans);
			known = { node, number: this.nodes.length };
			this.nodes.push(node);
			this.byKey.set(key, known);
		}
		return known;
	}
}
