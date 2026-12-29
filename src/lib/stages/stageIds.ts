/**
 * The elements of a used stage carry its id in theirs, `stage.<stage id>.<unique>`, so that a level can name
 * the maker and nobody can share what somebody else made.
 */
import { memberId, type ElementShow, type Member } from '#lib/elements/model.ts';

const borrowedId = /^stage\.([a-z0-9]{8,40})\./;

export function stageIdOf(id: string): string | undefined {
	return borrowedId.exec(id)?.[1];
}

export function stageElementId(stageId: string, unique: string): string {
	return `stage.${stageId}.${unique}`;
}

/** The id of a copy, which stays of the stage its original is of. */
export function copiedId(sourceId: string, makeId: () => string): string {
	const stageId = stageIdOf(sourceId);
	if (stageId === undefined) {
		return makeId();
	}
	return stageElementId(stageId, makeId());
}

/** The stages whose elements or groups the shows hold. */
export function stageIdsIn(shows: ElementShow[]): string[] {
	const things = shows.flatMap(({ elements, groups }) => [...elements, ...groups]);
	const ids = things.map(({ id }) => stageIdOf(id)).filter((id) => id !== undefined);
	return [...new Set(ids)];
}

export function renamedShow(show: ElementShow, nameOf: (id: string) => string): ElementShow {
	const { elements, groups } = show;
	const names = new Map([...elements, ...groups].map(({ id }) => [id, nameOf(id)]));
	const renamed = (member: Member): Member => {
		const id = names.get(memberId(member)) as string;
		if (typeof member === 'string') {
			return id;
		}
		return { ...member, id };
	};
	return {
		...show,
		elements: elements.map((element) => ({ ...element, id: names.get(element.id) as string })),
		groups: groups.map((group) => ({
			...group,
			id: names.get(group.id) as string,
			members: group.members.map(renamed)
		}))
	};
}
