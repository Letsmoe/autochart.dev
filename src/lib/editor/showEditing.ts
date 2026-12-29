/** Edits of a whole light show: groups, copies, and taking things away. They return a new show and leave the old one. */
import { applied } from '#lib/elements/affine.ts';
import { rowsOf, unmovedMatrix, writePlace } from '#lib/elements/matrices.ts';
import {
	isGroup,
	memberId,
	type ElementGroup,
	type ElementShow,
	type LightElement,
	type Member,
	type Thing,
	type Triple
} from '#lib/elements/model.ts';
import { combinedRotation } from '#lib/elements/turning.ts';
import { withChangedNumbers } from '#lib/elements/values.ts';
import { copiedId } from '#lib/stages/stageIds.ts';
import { withRest } from './cueEditing';
import { restColors } from './shownValues';
import {
	isUpright,
	mirrored,
	orbited,
	pivotOf,
	plainNumber,
	shifted,
	withPlaces
} from './thingChanges';

export type MakeId = () => string;

/** A show, and what was just added to it. */
export interface Added {
	show: ElementShow;
	ids: string[];
}

export function thingsOf({ elements, groups }: ElementShow): Thing[] {
	return [...elements, ...groups];
}

export function thingWith(show: ElementShow, id: string | undefined): Thing | undefined {
	return thingsOf(show).find((thing) => thing.id === id);
}

function changedList<Kind extends Thing>(list: Kind[], change: (thing: Kind) => Kind): Kind[] {
	const next = list.map(change);
	if (next.every((thing, index) => thing === list[index])) {
		return list;
	}
	return next;
}

/** Things that `change` returns as they are stay the same objects, and so do lists without a change. */
export function withThings(show: ElementShow, change: (thing: Thing) => Thing): ElementShow {
	return {
		...show,
		elements: changedList(show.elements, (element) => change(element) as LightElement),
		groups: changedList(show.groups, (group) => change(group) as ElementGroup)
	};
}

export function withChanged(
	show: ElementShow,
	ids: ReadonlySet<string>,
	change: (thing: Thing) => Thing
): ElementShow {
	return withThings(show, (thing) => {
		if (!ids.has(thing.id)) {
			return thing;
		}
		return change(thing);
	});
}

/** The things and all that is in them, through groups in groups too. */
export function withContents(show: ElementShow, ids: Iterable<string>): Set<string> {
	const found = new Set(ids);
	// A group stands below whatever it holds
	for (const group of show.groups.toReversed()) {
		if (found.has(group.id)) {
			group.members.forEach((member) => found.add(memberId(member)));
		}
	}
	return found;
}

/** The elements among the things and in the groups among them. */
export function elementIdsIn(show: ElementShow, ids: Iterable<string>): Set<string> {
	const all = withContents(show, ids);
	return new Set(show.elements.map(({ id }) => id).filter((id) => all.has(id)));
}

/** The groups that something is in, directly or through others, from the inside to the outside. */
export function groupsAround(show: ElementShow, id: string): ElementGroup[] {
	const inside = new Set([id]);
	return show.groups.filter((group) => {
		const isAround = group.members.some((member) => inside.has(memberId(member)));
		if (isAround) {
			inside.add(group.id);
		}
		return isAround;
	});
}

/** Without what is in another one of them, as that moves along anyway. */
export function outermost(show: ElementShow, ids: Iterable<string>): Set<string> {
	const chosen = new Set(ids);
	const held = show.groups.filter(({ id }) => chosen.has(id)).flatMap(({ members }) => members);
	const inside = withContents(show, held.map(memberId));
	return new Set([...chosen].filter((id) => !inside.has(id)));
}

function thingsById(show: ElementShow): Map<string, Thing> {
	return new Map(thingsOf(show).map((thing) => [thing.id, thing]));
}

/** The middle of where things are before their first cues. */
export function middleOf(things: Thing[]): Triple {
	const places = things.map((thing) => {
		const pivot = pivotOf(thing);
		return (thing.position || [0, 0, 0]).map((value, axis) => value + pivot[axis]);
	});
	return [0, 1, 2].map((axis) => {
		const values = places.map((place) => place[axis]);
		return plainNumber((Math.min(...values) + Math.max(...values)) / 2);
	}) as Triple;
}

/** The show with a new group around things, which turns around their middle. */
export function grouped(show: ElementShow, ids: Iterable<string>, groupId: string): ElementShow {
	const members = [...outermost(show, ids)];
	const known = thingsById(show);
	const things = members.map((id) => known.get(id)).filter((thing) => thing !== undefined);
	if (things.length === 0) {
		return show;
	}
	const group: ElementGroup = { id: groupId, members, pivot: middleOf(things) };
	return { ...show, groups: [...show.groups, group] };
}

/** Groups in an order in which every one only holds what stands above it, as close to the old one as possible. */
function sortedGroups(groups: ElementGroup[]): ElementGroup[] {
	const waiting = [...groups];
	const names = new Set(groups.map(({ id }) => id));
	const sorted: ElementGroup[] = [];
	const placed = new Set<string>();
	const isReady = ({ members }: ElementGroup) =>
		members.map(memberId).every((id) => !names.has(id) || placed.has(id));
	while (waiting.length > 0) {
		const [next] = waiting.splice(waiting.findIndex(isReady), 1);
		sorted.push(next);
		placed.add(next.id);
	}
	return sorted;
}

/** Puts more things into a group. A group cannot go into itself, or into one that is in it. */
export function withMembers(
	show: ElementShow,
	groupId: string,
	ids: Iterable<string>
): ElementShow {
	const group = show.groups.find(({ id }) => id === groupId);
	if (group === undefined) {
		return show;
	}
	const known = new Set(group.members.map(memberId));
	const fitting = [...ids].filter((id) => !known.has(id) && !withContents(show, [id]).has(groupId));
	if (fitting.length === 0) {
		return show;
	}
	const next = { ...group, members: [...group.members, ...fitting] };
	const groups = show.groups.map((one) => {
		if (one === group) {
			return next;
		}
		return one;
	});
	return { ...show, groups: sortedGroups(groups) };
}

function withoutMembersIn(group: ElementGroup, ids: ReadonlySet<string>): ElementGroup {
	const members = group.members.filter((member) => !ids.has(memberId(member)));
	if (members.length === group.members.length) {
		return group;
	}
	return { ...group, members };
}

/** Without groups that hold nothing, and without the places of those in others. */
function withoutEmptyGroups(show: ElementShow): ElementShow {
	const gone = new Set<string>();
	const groups: ElementGroup[] = [];
	for (const group of show.groups) {
		const next = withoutMembersIn(group, gone);
		if (next.members.length === 0) {
			gone.add(group.id);
			continue;
		}
		groups.push(next);
	}
	return { ...show, groups };
}

/** Takes things out of a group, which goes away with its last member. */
export function withoutMembers(
	show: ElementShow,
	groupId: string,
	ids: Iterable<string>
): ElementShow {
	const leaving = new Set(ids);
	const groups = show.groups.map((group) => {
		if (group.id !== groupId) {
			return group;
		}
		return withoutMembersIn(group, leaving);
	});
	return withoutEmptyGroups({ ...show, groups });
}

/** Things that are only in groups that go away. A group stands below what it holds, so all around it is known. */
function goneWith(show: ElementShow, chosen: ReadonlySet<string>): Set<string> {
	const held = new Set(chosen);
	const kept = new Set<string>();
	const isGone = (id: string) => chosen.has(id) || (held.has(id) && !kept.has(id));
	for (const { id, members } of show.groups.toReversed()) {
		let list = kept;
		if (isGone(id)) {
			list = held;
		}
		members.forEach((member) => list.add(memberId(member)));
	}
	return new Set([...held].filter(isGone));
}

/** Removes things. A group takes along what is in no other group that stays. */
export function withoutThings(show: ElementShow, ids: Iterable<string>): ElementShow {
	const gone = goneWith(show, new Set(ids));
	const stays = (thing: Thing) => !gone.has(thing.id);
	const groups = show.groups.filter(stays).map((group) => withoutMembersIn(group, gone));
	return withoutEmptyGroups({ ...show, elements: show.elements.filter(stays), groups });
}

/** A group that stands still, is as wide as high and deep, and always holds all of its members. */
function isRigid({ cues = [], motion, scale: [x, y, z] = [1, 1, 1], members }: ElementGroup) {
	const isTimed = members.some((member) => typeof member !== 'string');
	return cues.length === 0 && motion === undefined && x === y && y === z && !isTimed;
}

/** Whether a member can have the place it has in a rigid group without the group. */
function canTakeOver(thing: Thing, { rotation = [0, 0, 0], scale: [x] = [1, 1, 1] }: ElementGroup) {
	const isTurned = rotation.some((angle) => angle !== 0);
	if (isTurned && (thing.cues || []).some((cue) => cue.rotation !== undefined)) {
		return false;
	}
	const hasDistances = !isGroup(thing) && thing.arrangement !== undefined;
	return x === 1 || (!hasDistances && thing.motion?.type !== 'float');
}

/** Whether nothing would look different without the group, once its members have taken over what it does. */
export function dissolvesCleanly(show: ElementShow, groupId: string): boolean {
	const index = show.groups.findIndex(({ id }) => id === groupId);
	const group = show.groups[index];
	if (group === undefined || !isRigid(group)) {
		return false;
	}
	const members = new Set(group.members.map(memberId));
	const movedBefore = show.groups
		.slice(0, index)
		.some((earlier) => earlier.members.some((member) => members.has(memberId(member))));
	const known = thingsById(show);
	return !movedBefore && [...members].every((id) => canTakeOver(known.get(id) as Thing, group));
}

/** The thing as it is in a rigid group. */
function takenOver(thing: Thing, group: ElementGroup, paths: ElementShow['paths']): Thing {
	const { position = [0, 0, 0], rotation = [0, 0, 0], scale: [size] = [1, 1, 1] } = group;
	const [pivot, own] = [pivotOf(group), pivotOf(thing)];
	const matrix = unmovedMatrix();
	writePlace(matrix, new Float64Array(position), new Float64Array(rotation));
	const placed = (place: Triple): Triple => {
		const [x, y, z] = place.map((value, axis) => (value + own[axis] - pivot[axis]) * size);
		const [turnedX, turnedY, turnedZ] = applied(rowsOf(matrix, 0), [x, y, z]);
		return [turnedX + pivot[0] - own[0], turnedY + pivot[1] - own[1], turnedZ + pivot[2] - own[2]];
	};
	let next = withPlaces(thing, 'position', paths, placed);
	if (size !== 1) {
		next = withPlaces(next, 'scale', paths, ([x, y, z]) => [x * size, y * size, z * size]);
	}
	if (rotation.some((angle) => angle !== 0)) {
		next = withPlaces(next, 'rotation', paths, (value) => combinedRotation(rotation, value));
	}
	return withLightOf(next, group, paths);
}

function withLightOf(thing: Thing, group: ElementGroup, paths: ElementShow['paths']): Thing {
	const { brightness = 1, glow = 1, color } = group;
	const cues = (thing.cues || []).map((cue) => {
		const next = withChangedNumbers(cue, 'brightness', paths, (value) => value * brightness);
		return { ...withChangedNumbers(next, 'glow', paths, (value) => value * glow) };
	});
	let next: Thing = { ...thing };
	if (cues.length > 0) {
		next.cues = cues;
	}
	if (brightness !== 1) {
		next.brightness = (thing.brightness || Number(thing.brightness === undefined)) * brightness;
	}
	if (glow !== 1) {
		next.glow = (thing.glow || Number(thing.glow === undefined)) * glow;
	}
	if (color !== undefined) {
		cues.forEach((cue) => delete cue.color);
		next = withRest(next, 'color', restColors(thing).fill(color));
	}
	return next;
}

/** Takes a group away and leaves its members, which take over its place and light if `dissolvesCleanly`. */
export function ungrouped(show: ElementShow, groupId: string): ElementShow {
	const group = show.groups.find(({ id }) => id === groupId);
	if (group === undefined) {
		return show;
	}
	const isClean = dissolvesCleanly(show, groupId);
	const members = new Set(group.members.map(memberId));
	const changed = withChanged(show, members, (thing) => {
		if (!isClean) {
			return thing;
		}
		return takenOver(thing, group, show.paths);
	});
	const groups = changed.groups.flatMap((one) => {
		if (one.id === groupId) {
			return [];
		}
		return [withMembersInstead(one, group)];
	});
	return { ...changed, groups };
}

/** Members of a group that is gone go to the groups it was in, for the same time. */
function withMembersInstead(outer: ElementGroup, gone: ElementGroup): ElementGroup {
	if (!outer.members.some((member) => memberId(member) === gone.id)) {
		return outer;
	}
	const members = outer.members.flatMap((member): Member[] => {
		if (memberId(member) !== gone.id) {
			return [member];
		}
		if (typeof member === 'string') {
			return gone.members;
		}
		return gone.members.map((inner) => ({ ...member, id: memberId(inner) }));
	});
	return { ...outer, members };
}

/** The things with all that is in them, under new names. Nothing is in the show yet. */
export function copiesOfThings(show: ElementShow, ids: Iterable<string>, makeId: MakeId) {
	const wanted = withContents(show, ids);
	const names = new Map([...wanted].map((id) => [id, copiedId(id, makeId)]));
	const renamed = (member: Member): Member => {
		const id = names.get(memberId(member)) as string;
		if (typeof member === 'string') {
			return id;
		}
		return { ...member, id };
	};
	const elements = show.elements
		.filter(({ id }) => wanted.has(id))
		.map((element) => ({ ...element, id: names.get(element.id) as string }));
	const groups = show.groups
		.filter(({ id }) => wanted.has(id))
		.map((group) => ({
			...group,
			id: names.get(group.id) as string,
			members: group.members.map(renamed)
		}));
	return { elements, groups, names };
}

/** Adds copies of things; `change` gets each of the outermost ones, whose contents move along. */
export function withCopies(
	show: ElementShow,
	ids: Iterable<string>,
	makeId: MakeId,
	change: (thing: Thing) => Thing
): Added {
	const chosen = outermost(show, ids);
	const { elements, groups, names } = copiesOfThings(show, chosen, makeId);
	const added = [...chosen].map((id) => names.get(id) as string);
	const copies = withChanged(
		{ elements, groups, paths: show.paths, stage: [] },
		new Set(added),
		change
	);
	return {
		show: {
			...show,
			elements: [...show.elements, ...copies.elements],
			groups: [...show.groups, ...copies.groups]
		},
		ids: added
	};
}

/** `count` times the things in a line, the first of them being those that are there. */
export function copiedAlongLine(
	show: ElementShow,
	ids: Iterable<string>,
	{ count, step }: { count: number; step: Triple },
	makeId: MakeId
): Added {
	const chosen = [...ids];
	const result: Added = { show, ids: [...outermost(show, chosen)] };
	for (let copy = 1; copy < count; copy++) {
		const by = step.map((value) => value * copy) as Triple;
		const added = withCopies(result.show, chosen, makeId, (thing) =>
			shifted(thing, by, show.paths)
		);
		result.show = added.show;
		result.ids.push(...added.ids);
	}
	return result;
}

export interface RingOfCopies {
	count: number;
	/** Its x and y; every copy keeps its distance from the player. */
	middle: Triple;
	/** How much of the circle is covered. 360 closes it. */
	degrees: number;
	/** Whether the copies lean as they go around, like spokes. */
	isTurned: boolean;
}

/** `count` times the things around a point, the first of them being those that are there. */
export function copiedAroundRing(
	show: ElementShow,
	ids: Iterable<string>,
	{ count, middle, degrees, isTurned }: RingOfCopies,
	makeId: MakeId
): Added {
	const chosen = [...ids];
	const result: Added = { show, ids: [...outermost(show, chosen)] };
	let step = degrees / Math.max(1, count - 1);
	if (Math.abs(degrees) >= 360) {
		step = degrees / count;
	}
	for (let copy = 1; copy < count; copy++) {
		const added = copiedAround(
			result.show,
			chosen,
			{ middle, degrees: step * copy, isTurned },
			makeId
		);
		result.show = added.show;
		result.ids.push(...added.ids);
	}
	return result;
}

/** What turns in several directions or in its cues goes into a group that leans, as its angles cannot be added to. */
function copiedAround(
	show: ElementShow,
	ids: string[],
	{ middle, degrees, isTurned }: Omit<RingOfCopies, 'count'>,
	makeId: MakeId
): Added {
	const added = withCopies(show, ids, makeId, (thing) => {
		if (isTurned && !isUpright(thing)) {
			return thing;
		}
		const next = orbited(thing, middle, degrees, show.paths);
		if (!isTurned) {
			return next;
		}
		return withPlaces(next, 'rotation', show.paths, ([x, y, z]) => [x, y, z + degrees]);
	});
	const leaning = added.ids.filter(
		(id) => isTurned && !isUpright(thingWith(added.show, id) as Thing)
	);
	if (leaning.length === 0) {
		return added;
	}
	const group: ElementGroup = {
		id: makeId(),
		members: leaning,
		pivot: [middle[0], middle[1], 0],
		rotation: [0, 0, plainNumber(degrees)]
	};
	return {
		show: { ...added.show, groups: [...added.show.groups, group] },
		ids: [...added.ids.filter((id) => !leaning.includes(id)), group.id]
	};
}

/** The things and all that is in them as a mirror in the middle of the lane shows them. */
export function withMirrored(show: ElementShow, ids: Iterable<string>): ElementShow {
	return withChanged(show, withContents(show, ids), (thing) => mirrored(thing, show.paths));
}

export function withShifted(show: ElementShow, ids: Iterable<string>, by: Triple): ElementShow {
	return withChanged(show, outermost(show, ids), (thing) => shifted(thing, by, show.paths));
}
