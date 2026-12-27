/** Which light of a stage a channel follows. Whatever the stage does not have is replaced, so that elements stay lit. */
import { lightEventTypes, type LightDriver } from './model';

export interface ColoredGroup {
	id: number;
	lamps: number;
}

/** A light by its basic event type, or one lamp of a light group. */
export type StageLamp = { event: number } | { group: number; lamp: number };

/** `groups` are those of the stage that have colours; none for a stage that is lit by basic events. */
export function lampFor(
	light: Exclude<LightDriver, 'always'>,
	copy: number,
	groups: readonly ColoredGroup[]
): StageLamp {
	if ('group' in light) {
		const group = groups.find(({ id }) => id === light.group);
		if (group === undefined) {
			return lampFor({ event: light.group % lightEventTypes.length }, copy, groups);
		}
		return { group: group.id, lamp: copy % group.lamps };
	}
	if (groups.length === 0) {
		return light;
	}
	const standIn = groups[light.event % groups.length];
	return { group: standIn.id, lamp: copy % standIn.lamps };
}
