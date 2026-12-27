/**
 * What the star rating knows about a difficulty. The training reads its features from this same code, so any
 * change here needs a new training and a new version of the weights.
 */
import { CutDirection, type Difficulty, type Note, TempoMap } from '#lib/level/index.ts';
import { swingsOf, type Swing, type TimedNote } from './swings';

const windowSeconds = [1, 4, 15, 45];
const quantiles = [0.5, 0.75, 0.9, 0.97];
const resetDegrees = 100;
const shortestSpan = 5;
/** Notes of one hand this close can be brushed in one swing, whatever the chart means them to be. */
const brushedSeconds = 0.1;
const sustainedSeconds = 45;

interface Weighted {
	seconds: number;
	weight: number;
}

/** `sorted` goes up. */
function quantile(sorted: number[], share: number): number {
	if (sorted.length === 0) return 0;
	return sorted[Math.floor(share * (sorted.length - 1))];
}

function total(values: number[]): number {
	return values.reduce((sum, value) => sum + value, 0);
}

function shareOf<Item>(items: Item[], isCounted: (item: Item) => boolean): number {
	return items.filter(isCounted).length / Math.max(1, items.length);
}

/** At each item, the weight per second over the window that ends there. */
function ratesOver(items: Weighted[], window: number): number[] {
	let first = 0;
	let sum = 0;
	return items.map(({ seconds, weight }) => {
		sum += weight;
		while (items[first].seconds <= seconds - window) {
			sum -= items[first].weight;
			first++;
		}
		return sum / window;
	});
}

/** The busiest part and the usual ones, for a moment as well as for minutes. */
function rateFeatures(name: string, items: Weighted[]): [string, number][] {
	return windowSeconds.flatMap((window) => {
		const rates = ratesOver(items, window).sort((first, second) => first - second);
		return [
			[`${name}Rate${window}sMedian`, quantile(rates, 0.5)],
			[`${name}Rate${window}sHigh`, quantile(rates, 0.95)]
		] as [string, number][];
	});
}

/** A swing counts more the further the hand has to turn and to travel for it. */
function effort({ turn, distance, tilt }: Swing): number {
	return 1 + turn / 90 + distance / 3 + tilt / 180;
}

function strain(swing: Swing): number {
	return effort(swing) / swing.gap;
}

function strainFeatures(swings: Swing[]): [string, number][] {
	const strains = swings.map(strain).sort((first, second) => first - second);
	const speeds = swings.map(({ gap }) => 1 / gap).sort((first, second) => first - second);
	return quantiles.flatMap((share) => [
		[`strain${share * 100}`, quantile(strains, share)],
		[`speed${share * 100}`, quantile(speeds, share)]
	]);
}

function swingFeatures(swings: Swing[]): [string, number][] {
	const count = Math.max(1, swings.length);
	return [
		['meanTurn', total(swings.map(({ turn }) => turn)) / count],
		['meanDistance', total(swings.map(({ distance }) => distance)) / count],
		['meanTilt', total(swings.map(({ tilt }) => tilt)) / count],
		['resetShare', shareOf(swings, ({ turn }) => turn > resetDegrees)],
		['severalNotesShare', shareOf(swings, ({ noteCount }) => noteCount > 1)]
	];
}

function timedNotes(notes: Note[], tempo: TempoMap): TimedNote[] {
	return notes
		.map((note) => ({ note, seconds: tempo.seconds(note.beat) }))
		.sort((first, second) => first.seconds - second.seconds);
}

/** Seconds from the first to the last note. */
export function playedSeconds(difficulty: Difficulty, beatsPerMinute: number): number {
	const tempo = new TempoMap(beatsPerMinute, difficulty.beatmap.bpmEvents);
	const notes = timedNotes(difficulty.beatmap.notes, tempo);
	if (notes.length === 0) return 0;
	return notes[notes.length - 1].seconds - notes[0].seconds;
}

function swingsOfBothHands(notes: TimedNote[], swingSeconds?: number): Swing[][] {
	return [0, 1].map((color) =>
		swingsOf(
			notes.filter(({ note }) => note.color === color),
			swingSeconds
		)
	);
}

function byTime(first: Swing, second: Swing): number {
	return first.seconds - second.seconds;
}

function weighed(swings: Swing[]): Weighted[] {
	return swings.map((swing) => ({ seconds: swing.seconds, weight: effort(swing) }));
}

/** Effort per second over the hardest long part, for the least a player can get away with. */
export function sustainedEffort(difficulty: Difficulty, beatsPerMinute: number): number {
	const tempo = new TempoMap(beatsPerMinute, difficulty.beatmap.bpmEvents);
	const hands = swingsOfBothHands(timedNotes(difficulty.beatmap.notes, tempo), brushedSeconds);
	const rates = ratesOver(weighed(hands.flat().sort(byTime)), sustainedSeconds);
	return rates.reduce((highest, rate) => Math.max(highest, rate), 0);
}

/** Named features in a fixed order. */
export function chartFeatures(difficulty: Difficulty, beatsPerMinute: number): Map<string, number> {
	const { beatmap } = difficulty;
	const tempo = new TempoMap(beatsPerMinute, beatmap.bpmEvents);
	const notes = timedNotes(beatmap.notes, tempo);
	const hands = swingsOfBothHands(notes);
	const swings = hands.flat().sort(byTime);
	const span = Math.max(shortestSpan, playedSeconds(difficulty, beatsPerMinute));
	const moments = swings.map(({ seconds }) => ({ seconds, weight: 1 }));
	return new Map<string, number>([
		['logSpan', Math.log(span)],
		['logNotes', Math.log(1 + notes.length)],
		['notesPerSecond', notes.length / span],
		['swingsPerSecond', swings.length / span],
		['noteJumpSpeed', difficulty.noteJumpSpeed],
		['bombsPerSecond', beatmap.bombs.length / span],
		['wallsPerSecond', beatmap.walls.length / span],
		['chainsPerSecond', beatmap.chains.length / span],
		['arcsPerSecond', beatmap.arcs.length / span],
		['dotShare', shareOf(notes, ({ note }) => note.direction === CutDirection.any)],
		['topRowShare', shareOf(notes, ({ note }) => note.y === 2)],
		['handBalance', Math.min(...hands.map(({ length }) => length)) / Math.max(1, swings.length)],
		...swingFeatures(swings),
		...strainFeatures(swings),
		...rateFeatures('swing', moments),
		...rateFeatures('effort', weighed(swings))
	]);
}
