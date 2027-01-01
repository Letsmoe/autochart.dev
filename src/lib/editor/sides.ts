/** Lights on the left and on the right of the stage that are edited as one. */
import type { Beatmap, LevelObject } from '#lib/level/index.ts';
import { trackEvents, type Track } from './lighting';
import { mirroredTypes } from './operations';

const beatTolerance = 0.002;

function otherSide(name: string): string {
	return name.replace(/\b(left|right)\b/gi, (side) => {
		const others: Record<string, string> = {
			left: 'right',
			right: 'left',
			Left: 'Right',
			Right: 'Left'
		};
		return others[side] || side;
	});
}

/** The same lights on the other side, if the stage has them. */
export function partnerOf(track: Track, tracks: Track[]): Track | undefined {
	if (track.kind === 'boost') {
		return undefined;
	}
	if (track.kind === 'group') {
		const name = otherSide(track.name);
		return tracks.find((other) => other !== track && other.name === name);
	}
	const type = mirroredTypes[track.type];
	return tracks.find((other) => 'type' in other && other.type === type);
}

/** The items and what the other side does at the same beats. */
export function withPartners(
	beatmap: Beatmap,
	tracks: Track[],
	items: Iterable<LevelObject>
): Set<LevelObject> {
	const all = new Set(items);
	const events = trackEvents(beatmap, tracks);
	tracks.forEach((track, index) => {
		const partner = partnerOf(track, tracks);
		if (partner === undefined) {
			return;
		}
		const chosen = events[index].filter((event) => all.has(event));
		const others = events[tracks.indexOf(partner)];
		for (const { beat } of chosen) {
			const match = others.find((other) => Math.abs(other.beat - beat) < beatTolerance);
			if (match !== undefined) {
				all.add(match);
			}
		}
	});
	return all;
}
