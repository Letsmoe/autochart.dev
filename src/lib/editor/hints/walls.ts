/** What walls ask of the player. */
import type { Wall } from '#lib/level/index.ts';
import type { Hint } from './hint';
import type { Check, Timed } from './judgedLevel';
import { coversColumn } from './places';

const mostDodges = 3;
const dodgeSeconds = 1;

/** Whether ducking does not help. */
function blocksHead(wall: Wall): boolean {
	const top = wall.y + wall.height;
	return (wall.y <= 0 && top >= 3) || (wall.y > 0 && wall.y < 2 && top >= 3);
}

export const roomToStand: Check = (level) => {
	const hints: Hint[] = [];
	let open: Wall[] = [];
	for (const { item: wall } of level.walls) {
		if (!blocksHead(wall)) {
			continue;
		}
		open = open.filter((other) => other.beat + other.duration > wall.beat);
		const beside = open.filter((other) => level.isSameSide(other.beat, wall.beat));
		const blocked = [1, 2].map((column) =>
			[wall, ...beside].find((other) => coversColumn(other, column))
		);
		const isNew = coversColumn(wall, 1) || coversColumn(wall, 2);
		const [left, right] = blocked;
		if (isNew && left !== undefined && right !== undefined) {
			const walls = [...new Set([left, right])];
			const message = 'Walls block both middle columns.';
			hints.push({ rule: 'noRoom', beat: wall.beat, message, objects: { walls } });
		}
		open.push(wall);
	}
	return hints;
};

/** The walls that each make the head change sides. */
function dodges(walls: Timed<Wall>[]): Timed<Wall>[] {
	let latest: number | undefined;
	return walls.filter(({ item }) => {
		const columns = [1, 2].filter((column) => coversColumn(item, column));
		if (!blocksHead(item) || columns.length !== 1 || columns[0] === latest) {
			return false;
		}
		latest = columns[0];
		return true;
	});
}

export const quickDodges: Check = ({ walls }) => {
	const hints: Hint[] = [];
	let run: Timed<Wall>[] = [];
	for (const dodge of dodges(walls)) {
		run = [...run.filter(({ seconds }) => seconds > dodge.seconds - dodgeSeconds), dodge];
		if (run.length < mostDodges) {
			continue;
		}
		hints.push({
			rule: 'dodging',
			beat: run[0].item.beat,
			message: `${run.length} dodges within a second.`,
			objects: { walls: run.map(({ item }) => item) }
		});
		run = [];
	}
	return hints;
};
