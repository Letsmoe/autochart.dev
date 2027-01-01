/** How a level starts and ends, and what ranked levels have to have. */
import type { Beatmap } from '#lib/level/index.ts';
import type { Hint } from './hint';
import { objectsOf, type Check } from './judgedLevel';

const earliestNoteSeconds = 1.5;
const quietEndSeconds = 2;
const rankedSeconds = 45;
const notesBeforeChains = 16;
const lightsPerBeat = 1;
/** The event types of the five groups of lamps. */
const lampTypes = [0, 1, 2, 3, 4];

export const startOfLevel: Check = ({ objects }) => {
	const [first] = objects;
	if (first === undefined || first.seconds >= earliestNoteSeconds) {
		return [];
	}
	const message = 'The first note comes before the player is ready.';
	return [{ rule: 'early', beat: first.item.beat, message, objects: objectsOf(first.item) }];
};

export const endOfLevel: Check = ({ objects, facts }) => {
	const last = objects.at(-1);
	const songSeconds = facts?.songSeconds || 0;
	if (last === undefined || songSeconds === 0 || last.seconds <= songSeconds - quietEndSeconds) {
		return [];
	}
	const { item } = last;
	if (last.seconds > songSeconds) {
		const message = 'The last object comes after the end of the song.';
		return [{ rule: 'afterSong', beat: item.beat, message, objects: objectsOf(item) }];
	}
	const message = `${(songSeconds - last.seconds).toFixed(1)} s are left after the last object.`;
	return [{ rule: 'lateEnd', beat: item.beat, message, objects: objectsOf(item) }];
};

export const lengthOfLevel: Check = ({ notes, facts }) => {
	const [first, last] = [notes[0], notes.at(-1)];
	if (facts === undefined || first === undefined || last === undefined) {
		return [];
	}
	const seconds = last.seconds - first.seconds;
	if (seconds >= rankedSeconds) {
		return [];
	}
	const message = `${Math.floor(seconds)} s from the first to the last note.`;
	return [{ rule: 'short', beat: last.item.beat, message, objects: {} }];
};

export const chainsAtTheStart: Check = ({ notes, chains, facts }) => {
	const [chain] = chains;
	if (facts === undefined || chain === undefined) {
		return [];
	}
	const before = notes.filter(({ seconds }) => seconds < chain.seconds).length;
	if (before >= notesBeforeChains) {
		return [];
	}
	const { item } = chain;
	const message = `A chain after ${before} notes.`;
	return [{ rule: 'earlyChain', beat: item.beat, message, objects: { chains: [item] } }];
};

function lightCount({ basicEvents, colorGroups }: Beatmap): number {
	return colorGroups.length + basicEvents.filter(({ type }) => lampTypes.includes(type)).length;
}

export const enoughLights: Check = ({ beatmap, notes, tempo, facts }): Hint[] => {
	const beats = tempo.beat(facts?.songSeconds || 0);
	const average = lightCount(beatmap) / beats;
	if (beats === 0 || notes.length === 0 || average >= lightsPerBeat) {
		return [];
	}
	const message = `${average.toFixed(1)} light events per beat.`;
	return [{ rule: 'fewLights', beat: 0, message, objects: {} }];
};
