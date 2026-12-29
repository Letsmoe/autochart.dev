/**
 * How many moments with notes per second a generated chart is asked to have, as the generator knows it. Pages show
 * it as more or fewer notes than usual, because a slow song has no room for a high density.
 */
import { difficultyNames } from '#lib/level/index.ts';

const lowestDensity = 1;
const highestDensity = 11;
/** How many times denser or thinner than usual the ends of the scale are. */
const reach = 2.5;

export const densityScale = { min: -1, max: 1, step: 0.05 };

/** What the generator writes for a difficulty when it is not told. */
const usualDensities: Record<string, number> = {
	Easy: 1.5,
	Normal: 2.1,
	Hard: 2.8,
	Expert: 3.5,
	ExpertPlus: 4.2
};

export function densityOf(name: string): number {
	return usualDensities[name];
}

/** What the end of the scale on the side of `position` multiplies the usual density with. */
function factorAtEnd(name: string, position: number): number {
	const usual = densityOf(name);
	if (position < 0) return Math.max(lowestDensity, usual / reach) / usual;
	return Math.min(highestDensity, usual * reach) / usual;
}

/** `position` is a place on the scale; 0 is what the difficulty usually has. */
export function densityAt(name: string, position: number): number {
	const density = densityOf(name) * factorAtEnd(name, position) ** Math.abs(position);
	return Math.round(density * 100) / 100;
}

/** The place on the scale that gives this density. */
export function densityPosition(name: string, density: number): number {
	const exponent = Math.log(density / densityOf(name));
	const steps = exponent / Math.abs(Math.log(factorAtEnd(name, exponent))) / densityScale.step;
	return Math.round(steps) * densityScale.step;
}

export function densityLabel(position: number): string {
	if (position < -0.55) return 'Far fewer notes';
	if (position < -0.08) return 'Fewer notes';
	if (position < 0.08) return 'What fits';
	if (position < 0.55) return 'More notes';
	return 'Many more notes';
}

/** The chosen difficulties from easy to hard. */
export function difficultiesIn(densities: Record<string, number>): string[] {
	return difficultyNames.filter((name) => name in densities);
}
