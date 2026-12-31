/** Loud parts are busy, quiet parts leave room, and no hand hurries. */
import {
	at,
	beatText,
	byBeat,
	handName,
	moments,
	secondsBetween,
	within,
	type Finding,
	type Rule,
	type Section,
	type Work
} from './finding.ts';

function count(work: Work, part: Section): number {
	return moments(work.beatmap.notes).filter((beat) => within(beat, part)).length;
}

export function keepsBusy(part: Section, fewest: number, most: number): Rule {
	return (work) => {
		const notes = count(work, part);
		const where = `from ${beatText(part.first)} to ${beatText(part.end)}`;
		if (notes < fewest) {
			return [at(part.first, `Too empty for the loud part ${where}: ${notes} notes.`)];
		}
		if (notes > most) {
			return [at(part.first, `Too much ${where}: ${notes} notes. Aim for ${most} at most.`)];
		}
		return [];
	};
}

export function rests(part: Section, most: number): Rule {
	return (work) => {
		const notes = count(work, part);
		if (notes <= most) {
			return [];
		}
		const message = `The music calms down at ${beatText(part.first)}, but you have ${notes} notes there. Keep ${most} at most.`;
		return [at(part.first, message)];
	};
}

function hurried(work: Work, color: number, leastSeconds: number): Finding[] {
	const notes = work.beatmap.notes.filter((note) => note.color === color).sort(byBeat);
	const rushed = notes.filter((note, index) => {
		if (index === 0) {
			return false;
		}
		const gap = secondsBetween(work, notes[index - 1].beat, note.beat);
		return gap > 0.01 && gap < leastSeconds;
	});
	return rushed.map((note) => {
		const message = `Your ${handName(color)} hand has no time to breathe at ${beatText(note.beat)}.`;
		return at(note.beat, message);
	});
}

/** No hand swings twice within less than this. */
export function unhurried(leastSeconds: number): Rule {
	return (work) => [...hurried(work, 0, leastSeconds), ...hurried(work, 1, leastSeconds)];
}
