/** How the two sabers move: swings in turn, hands that don't clash, and time between swings. */
import { sameSwing } from '#lib/editor/playability.ts';
import { CutDirection, type Note } from '#lib/level/index.ts';
import {
	at,
	beatText,
	beatTolerance,
	byBeat,
	handName,
	secondsBetween,
	type Finding,
	type Rule,
	type Work
} from './finding.ts';

/** After a break this long, a hand has drawn back and may swing the same way again. */
const resetSeconds = 1.8;

const { up, down, left, right, upLeft, upRight, downLeft, downRight, any } = CutDirection;

const opposites: Record<number, number> = {
	[up]: down,
	[down]: up,
	[left]: right,
	[right]: left,
	[upLeft]: downRight,
	[downRight]: upLeft,
	[upRight]: downLeft,
	[downLeft]: upRight,
	[any]: any
};

const directionNames = [
	'up',
	'down',
	'left',
	'right',
	'up and left',
	'up and right',
	'down and left',
	'down and right'
];

/** A dot is swung back the way the hand came. */
function swingOf(note: Note, previous: Note | undefined): Note {
	if (note.direction !== any || previous === undefined) {
		return note;
	}
	return { ...note, direction: opposites[previous.direction] };
}

function isRepeat(work: Work, previous: Note, next: Note): boolean {
	const gap = secondsBetween(work, previous.beat, next.beat);
	return gap > 0.01 && gap < resetSeconds && sameSwing(previous, next);
}

function handFlow(work: Work, color: number): Finding[] {
	const findings: Finding[] = [];
	let previous: Note | undefined;
	for (const note of work.beatmap.notes.filter((item) => item.color === color).sort(byBeat)) {
		const swing = swingOf(note, previous);
		if (previous !== undefined && isRepeat(work, previous, swing)) {
			const way = directionNames[swing.direction];
			const message = `Your ${handName(color)} hand has to go ${way} twice at ${beatText(note.beat)}.`;
			findings.push(at(note.beat, message));
		}
		previous = swing;
	}
	return findings;
}

/** Each hand swings there and back. */
export const flows: Rule = (work) => [...handFlow(work, 0), ...handFlow(work, 1)];

function pairs(notes: Note[]): [Note, Note][] {
	const reds = notes.filter((note) => note.color === 0);
	return reds.flatMap((red) => {
		const together = notes.filter(
			(note) => note.color === 1 && Math.abs(note.beat - red.beat) < beatTolerance
		);
		return together.map((blue): [Note, Note] => [red, blue]);
	});
}

const rightward: number[] = [right, upRight, downRight];
const leftward: number[] = [left, upLeft, downLeft];

/** Both sabers moving towards each other hit one another. */
export const noClashes: Rule = ({ beatmap }) => {
	const clashing = pairs(beatmap.notes).filter(
		([red, blue]) =>
			red.x < blue.x && rightward.includes(red.direction) && leftward.includes(blue.direction)
	);
	return clashing.map(([red]) =>
		at(red.beat, `Your sabers crash into each other at ${beatText(red.beat)}.`)
	);
};

export const noCrossedPairs: Rule = ({ beatmap }) => {
	const crossed = pairs(beatmap.notes).filter(([red, blue]) => red.x > blue.x);
	return crossed.map(([red]) => {
		const message = `Both hands cross at the same moment at ${beatText(red.beat)}. Cross one at a time.`;
		return at(red.beat, message);
	});
};

/** A note on the far side, which its hand has to reach across for. */
export function isCrossover(note: Note): boolean {
	if (note.color === 0) {
		return note.x >= 2;
	}
	return note.x <= 1;
}

export function crossesOver(count: number): Rule {
	return ({ beatmap }) => {
		if (beatmap.notes.filter(isCrossover).length >= count) {
			return [];
		}
		const message = 'Nothing crosses over yet. Put a note on the other hand’s side.';
		return [{ message }];
	};
}
