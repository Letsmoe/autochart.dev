/** Chains that the game draws badly or hands cannot follow. */
import type { Chain, Note } from '#lib/level/index.ts';
import { angleBetween, cutAngle } from '#lib/rating/swings.ts';
import type { Hint, HintRule } from './hint';
import { isSamePlace, wayBetween, type Check, type JudgedLevel } from './judgedLevel';

const beatTolerance = 0.002;
const mostBend = 45;
/** Cells from one link to the next. */
const widestGap = 1.333;
/** Between rows, which are closer together than columns. */
const widestSlantedGap = widestGap * 1.1;

function headOf(chain: Chain, notes: Note[]): Note | undefined {
	return notes.find(
		(note) =>
			Math.abs(note.beat - chain.beat) < beatTolerance &&
			note.color === chain.color &&
			isSamePlace(note, chain)
	);
}

function bendOf(chain: Chain, head: Note): number {
	const angle = cutAngle(head);
	const tail = { x: chain.tailX, y: chain.tailY };
	if (angle === undefined || isSamePlace(chain, tail)) {
		return 0;
	}
	return angleBetween(angle, wayBetween(chain, tail));
}

function hasGaps({ x, y, tailX, tailY, squish, slices }: Chain): boolean {
	const gap = (Math.hypot(tailX - x, tailY - y) * squish) / (slices - 1);
	if (y === tailY) {
		return gap > widestGap;
	}
	return gap > widestSlantedGap;
}

/** The hand's next note after the chain has begun, if the chain takes longer than what is left until then. */
function rushedNote({ notes, tempo }: JudgedLevel, chain: Chain): Note | undefined {
	const end = tempo.seconds(chain.tailBeat);
	const length = end - tempo.seconds(chain.beat);
	const next = notes.find(
		({ item }) => item.color === chain.color && item.beat > chain.beat + beatTolerance
	);
	if (next === undefined || next.seconds - end >= length) {
		return undefined;
	}
	return next.item;
}

function chainHints(level: JudgedLevel, chain: Chain): Hint[] {
	const head = headOf(chain, level.beatmap.notes);
	const hint = (rule: HintRule, message: string, notes: (Note | undefined)[]): Hint => ({
		rule,
		beat: chain.beat,
		message,
		objects: { chains: [chain], notes: notes.filter((note) => note !== undefined) }
	});
	if (head === undefined) {
		return [hint('chainHead', 'A chain without a note at its start.', [])];
	}
	if (chain.slices < 2) {
		return [hint('chainHead', 'A chain without links.', [head])];
	}
	if (chain.tailBeat < chain.beat) {
		return [hint('chainHead', 'A chain that ends before it starts.', [head])];
	}
	const hints: Hint[] = [];
	const bend = bendOf(chain, head);
	if (bend > mostBend + 0.01) {
		hints.push(hint('chainBend', `A chain that bends by ${Math.round(bend)}°.`, [head]));
	}
	if (hasGaps(chain)) {
		hints.push(hint('chainGaps', 'A chain whose links are far apart.', [head]));
	}
	const rushed = rushedNote(level, chain);
	if (rushed !== undefined) {
		hints.push(hint('chainRushed', 'The next note comes too soon after a chain.', [head, rushed]));
	}
	return hints;
}

export const wholeChains: Check = (level) => {
	return level.chains.flatMap(({ item }) => chainHints(level, item));
};
