/** Lights that move with the music and are safe to look at. */
import { strobeStepBeats } from '#lib/editor/lightEffects.ts';
import type { BasicEvent } from '#lib/level/index.ts';
import { beatsPerBar, drumBeats, melodyBeats } from '../songs.ts';
import {
	at,
	beatText,
	beatTolerance,
	byBeat,
	isOn,
	within,
	type Finding,
	type Rule,
	type Section,
	type Work
} from './finding.ts';

/** The back, ring, laser and centre lights. */
const lampTypes = [0, 1, 2, 3, 4];

function switchedOn({ beatmap }: Work): BasicEvent[] {
	return beatmap.basicEvents
		.filter((event) => lampTypes.includes(event.type) && event.value !== 0)
		.sort(byBeat);
}

export const lightsOnSound: Rule = (work) => {
	const sounds = [...drumBeats(work.song), ...work.song.hat, ...melodyBeats(work.song)];
	const lost = [...new Set(switchedOn(work).map((event) => event.beat))].filter(
		(beat) => !isOn(beat, sounds)
	);
	return lost.map((beat) =>
		at(beat, `A light changes at ${beatText(beat)}, but nothing plays there.`)
	);
};

export function lightsEveryBar(section: Section): Rule {
	return (work) => {
		const lights = switchedOn(work);
		const findings: Finding[] = [];
		for (let start = section.first; start < section.end; start += beatsPerBar) {
			const bar = { first: start, end: start + beatsPerBar };
			if (!lights.some((event) => within(event.beat, bar))) {
				findings.push(at(start, `The bar at ${beatText(start)} stays dark.`));
			}
		}
		return findings;
	};
}

/** A crash is the biggest moment, so more than one light answers it. */
export function crashesGlow(beats: number[]): Rule {
	return (work) => {
		const lights = switchedOn(work);
		const weak = beats.filter((beat) => {
			const together = lights.filter((event) => Math.abs(event.beat - beat) < beatTolerance);
			return new Set(together.map((event) => event.type)).size < 2;
		});
		return weak.map((beat) =>
			at(beat, `The crash at ${beatText(beat)} is small. Light two or more lanes there.`)
		);
	};
}

function tooFast(work: Work, type: number): Finding[] {
	const track = { kind: 'light' as const, name: '', type };
	const shortest = strobeStepBeats({
		effect: 'strobe',
		tracks: [track],
		firstBeat: 0,
		endBeat: 0,
		stepBeats: 0,
		beatsPerMinute: work.song.beatsPerMinute,
		brush: { color: 0, style: 'on', brightness: 1 }
	});
	const events = switchedOn(work).filter((event) => event.type === type);
	const fast = events.filter(
		(event, index) => index > 0 && event.beat - events[index - 1].beat < shortest - beatTolerance
	);
	return fast.map((event) =>
		at(event.beat, `The light flashes too fast at ${beatText(event.beat)}.`)
	);
}

export const calmFlashes: Rule = (work) => lampTypes.flatMap((type) => tooFast(work, type));
