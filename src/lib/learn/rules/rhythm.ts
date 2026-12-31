/** Notes and the music: what they sit on and how many there are. */
import { CutDirection } from '#lib/level/index.ts';
import { beatsPerBar, drumBeats, melodyBeats } from '../songs.ts';
import {
	at,
	beatText,
	handName,
	isOn,
	moments,
	within,
	type Finding,
	type Rule,
	type Section,
	type Work
} from './finding.ts';

export function notesOnSound(heard: (work: Work) => number[], what: string): Rule {
	return (work) => {
		const beats = heard(work);
		const lost = moments(work.beatmap.notes).filter((beat) => !isOn(beat, beats));
		return lost.map((beat) => at(beat, `There is no ${what} at ${beatText(beat)}.`));
	};
}

export const onDrums = notesOnSound(({ song }) => drumBeats(song), 'drum');

export const onAnySound = notesOnSound(
	({ song }) => [...drumBeats(song), ...melodyBeats(song)],
	'drum or melody note'
);

function bars({ first, end }: Section): Section[] {
	return Array.from({ length: (end - first) / beatsPerBar }, (_, index) => {
		const start = first + index * beatsPerBar;
		return { first: start, end: start + beatsPerBar };
	});
}

function barName(section: Section, bar: Section): string {
	return `Bar ${(bar.first - section.first) / beatsPerBar + 1}`;
}

export function fillsBars(section: Section, perBar: number): Rule {
	return ({ beatmap }) => {
		const beats = moments(beatmap.notes);
		const thin = bars(section).filter(
			(bar) => beats.filter((beat) => within(beat, bar)).length < perBar
		);
		return thin.map((bar) => {
			const message = `${barName(section, bar)} needs at least ${perBar} notes. It starts at ${beatText(bar.first)}.`;
			return at(bar.first, message);
		});
	};
}

export function eachHandHits(section: Section, count: number): Rule {
	return ({ beatmap }) => {
		const inside = beatmap.notes.filter((note) => within(note.beat, section));
		const idle = [0, 1].filter(
			(color) => inside.filter((note) => note.color === color).length < count
		);
		return idle.map((color) => {
			const message = `Your ${handName(color)} hand needs at least ${count} notes from ${beatText(section.first)} on.`;
			return at(section.first, message);
		});
	};
}

export function hasArrows(count: number): Rule {
	return ({ beatmap }) => {
		const arrows = beatmap.notes.filter((note) => note.direction !== CutDirection.any);
		if (arrows.length >= count) {
			return [];
		}
		return [{ message: `Give at least ${count} notes an arrow. Dots don’t count here.` }];
	};
}

/** Whether the notes of a bar are all on one voice, and enough of it. */
function follows(beats: number[], voice: number[], bar: Section): boolean {
	const heard = voice.filter((beat) => within(beat, bar));
	const onVoice = beats.every((beat) => isOn(beat, heard));
	return onVoice && beats.length >= Math.ceil(heard.length / 2);
}

function barFinding(work: Work, section: Section, bar: Section): Finding[] {
	const beats = moments(work.beatmap.notes).filter((beat) => within(beat, bar));
	const drums = drumBeats(work.song);
	const melody = melodyBeats(work.song);
	if (follows(beats, drums, bar) || follows(beats, melody, bar)) {
		return [];
	}
	const name = barName(section, bar);
	const stray = beats.find((beat) => !isOn(beat, drums) && !isOn(beat, melody));
	if (stray !== undefined) {
		return [at(stray, `Nothing plays at ${beatText(stray)}.`)];
	}
	const mixes =
		beats.some((beat) => !isOn(beat, drums)) && beats.some((beat) => !isOn(beat, melody));
	if (mixes) {
		return [at(bar.first, `${name} mixes drums and melody. Pick one for the whole bar.`)];
	}
	return [at(bar.first, `${name} is too empty. Catch at least half of what you follow.`)];
}

export function followsOneVoice(section: Section): Rule {
	return (work) => bars(section).flatMap((bar) => barFinding(work, section, bar));
}
