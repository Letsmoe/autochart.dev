/** The tree of light elements: what is outermost, and the contents of the open groups. */
import { isGroup, memberId, type ElementShow, type Thing } from '#lib/elements/model.ts';
import { groupsAround, outermost, thingsOf } from './showEditing';

export interface ElementRow {
	thing: Thing;
	/** How many open groups it is in. */
	depth: number;
	/** Undefined for what has nothing inside. */
	isOpen?: boolean;
}

/** The groups that have to be open to see these things. */
export function groupsAroundAll(show: ElementShow, ids: readonly string[]): string[] {
	return ids.flatMap((id) => groupsAround(show, id).map((group) => group.id));
}

/** Those of a large show up to a number, so that a page can show them. */
export function elementRows(
	show: ElementShow,
	openIds: ReadonlySet<string>,
	most: number
): ElementRow[] {
	const things = new Map(thingsOf(show).map((thing) => [thing.id, thing]));
	const rows: ElementRow[] = [];
	const addRow = (id: string, depth: number): void => {
		const thing = things.get(id);
		if (thing === undefined || rows.length >= most) {
			return;
		}
		if (!isGroup(thing)) {
			rows.push({ thing, depth });
			return;
		}
		const isOpen = openIds.has(id);
		rows.push({ thing, depth, isOpen });
		if (isOpen) {
			new Set(thing.members.map(memberId)).forEach((member) => addRow(member, depth + 1));
		}
	};
	outermost(show, things.keys()).forEach((id) => addRow(id, 0));
	return rows;
}
