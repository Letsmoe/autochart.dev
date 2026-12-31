/** Walls and bombs: never a trap, never pointless. */
import { CutDirection, type Bomb, type Note, type Wall } from '#lib/level/index.ts';
import {
	at,
	beatText,
	beatTolerance,
	handName,
	secondsBetween,
	type Finding,
	type Rule,
	type Work
} from './finding.ts';

/** Where each cut moves the saber, as columns and rows. */
const steps = [
	[0, 1],
	[0, -1],
	[-1, 0],
	[1, 0],
	[-1, 1],
	[1, 1],
	[-1, -1],
	[1, -1]
];

/** How long before and after its note a saber is still on its way. */
const windUpSeconds = 0.2;
const followSeconds = 0.35;

/** Whether the bomb lies where the saber comes from or goes to around the note. */
function isInSwing(work: Work, note: Note, bomb: Bomb): boolean {
	const gap = secondsBetween(work, note.beat, bomb.beat);
	if (note.direction === CutDirection.any || gap < -windUpSeconds || gap > followSeconds) {
		return false;
	}
	let side = 1;
	if (gap < 0) {
		side = -1;
	}
	const [stepX, stepY] = steps[note.direction];
	return bomb.x === note.x + stepX * side && bomb.y === note.y + stepY * side;
}

export const bombsClearOfSwings: Rule = (work) => {
	const { notes, bombs } = work.beatmap;
	return bombs.flatMap((bomb) => {
		const note = notes.find((candidate) => isInSwing(work, candidate, bomb));
		if (note === undefined) {
			return [];
		}
		const message = `Your ${handName(note.color)} saber swings into the bomb at ${beatText(bomb.beat)}.`;
		return [at(bomb.beat, message)];
	});
};

function covers(wall: Wall, column: number): boolean {
	return column >= wall.x && column < wall.x + wall.width;
}

/** From the floor up, so that only stepping aside helps. */
function isFull(wall: Wall): boolean {
	return wall.y === 0 && wall.height >= 3;
}

/** A wall in one of the two middle columns makes the player step aside or duck. */
function movesPlayer(wall: Wall): boolean {
	const ducks = wall.y >= 2 && covers(wall, 1) && covers(wall, 2);
	const stepsAside = isFull(wall) && (covers(wall, 1) || covers(wall, 2));
	return ducks || stepsAside;
}

export const wallsMakeYouMove: Rule = ({ beatmap }) => {
	if (beatmap.walls.some(movesPlayer)) {
		return [];
	}
	const message = 'No wall makes you move. Put one in column 2 or 3.';
	return [{ message }];
};

function overlap(first: Wall, second: Wall, slack: number): boolean {
	return (
		first.beat <= second.beat + second.duration + slack &&
		second.beat <= first.beat + first.duration + slack
	);
}

/** Both middle columns blocked, or swapped faster than a person steps across. */
export const leavesRoom: Rule = ({ beatmap, tempo }) => {
	const lefts = beatmap.walls.filter((wall) => isFull(wall) && covers(wall, 1));
	const rights = beatmap.walls.filter((wall) => isFull(wall) && covers(wall, 2));
	const slack = 0.4 / (tempo.seconds(1) - tempo.seconds(0));
	const findings: Finding[] = [];
	for (const wall of lefts) {
		const other = rights.find((candidate) => overlap(wall, candidate, slack));
		if (other === undefined) {
			continue;
		}
		const beat = Math.max(wall.beat, other.beat);
		findings.push(at(beat, `There is nowhere to stand at ${beatText(beat)}.`));
	}
	return findings;
};

/** With a wall beside the player, the column past it is out of reach. */
export const notesWithinReach: Rule = ({ beatmap }) => {
	const hidden = beatmap.notes.filter((note) =>
		beatmap.walls.some((wall) => {
			const isAlongside =
				note.beat > wall.beat - beatTolerance && note.beat < wall.beat + wall.duration;
			const beyondLeft = covers(wall, 1) && note.x === 0;
			const beyondRight = covers(wall, 2) && note.x === 3;
			return isFull(wall) && isAlongside && (beyondLeft || beyondRight);
		})
	);
	return hidden.map((note) =>
		at(note.beat, `The note at ${beatText(note.beat)} is behind a wall.`)
	);
};

export function atLeast(walls: number, bombs: number): Rule {
	return ({ beatmap }) => {
		const findings: Finding[] = [];
		if (beatmap.walls.length < walls) {
			findings.push({ message: `Add a wall. You need ${walls} or more.` });
		}
		if (beatmap.bombs.length < bombs) {
			findings.push({ message: `Add a bomb. You need ${bombs} or more.` });
		}
		return findings;
	};
}
