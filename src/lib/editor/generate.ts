/** Generating in the editor: a new level from a song, or new parts for the edited one. */
import {
	generateLevel,
	type ExtraAmounts,
	type GenerationHooks,
	type GenerationOptions
} from '#lib/generation/index.ts';
import {
	readLevel,
	recordGenerated,
	requestedDensity,
	seedOf,
	withRequestedDensity,
	type Difficulty,
	type Level
} from '#lib/level/index.ts';
import { difficultiesIn } from '#lib/generation/density.ts';
import { songOf } from '#lib/preview/levelChoice.ts';
import { stageInfo } from '#lib/preview/stages/catalog.ts';
import { withCarriedLights } from './lightTransfer';
import { continuationOf, type Span } from './continuation';
import {
	emptied,
	hasLights,
	sameDifficulty,
	takeOver,
	withSeed,
	type GeneratedDifficulties,
	type Part
} from './difficulties';
import { estimateGrid, retime, snappedToGrid } from './tempoGrid';

/** A level on the beat grid of its song, different every time. */
export async function generateFromSong(
	song: File,
	options: Omit<GenerationOptions, 'seed'>,
	hooks: GenerationHooks
): Promise<Level> {
	const generated = await generateLevel(song, { ...options, seed: newSeed() }, hooks);
	const level = await readLevel(generated.archive, { dropOtherFiles: true });
	const grid = estimateGrid(generated.beatTimes);
	if (grid === undefined) {
		return recordGenerated(level);
	}
	return recordGenerated(snappedToGrid(retime(level, grid)));
}

/** A level without notes on the beat grid of its song. */
export async function emptyFromSong(
	song: File,
	options: Pick<GenerationOptions, 'difficulties' | 'stage' | 'cover'>,
	hooks: GenerationHooks
): Promise<Level> {
	const extras = { arcs: false, chains: false, bombs: false, walls: false };
	const beatOptions = { ...options, extras, lights: false, onlyBeat: true };
	return emptied(await generateFromSong(song, beatOptions, hooks));
}

export const usualAmounts: ExtraAmounts = { arcs: 0, chains: 0 };

/** The lowest amount leaves an extra out. */
export function extrasFor(
	amounts: ExtraAmounts,
	obstacles: { bombs: boolean; walls: boolean }
): Pick<GenerationOptions, 'amounts' | 'extras'> {
	return {
		amounts,
		extras: { ...obstacles, arcs: amounts.arcs > -1, chains: amounts.chains > -1 }
	};
}

export interface Regeneration {
	part: Part;
	span?: Span;
	/** The usual ones if missing. */
	amounts?: ExtraAmounts;
	/** If missing, that of the notes around the span, or what the difficulty was generated with before. */
	density?: number;
}

export function newSeed(): number {
	return crypto.getRandomValues(new Uint32Array(1))[0];
}

/** New lights keep the notes' seed, so they are made for the same notes; new notes need another one. */
function seedFor(level: Level, part: Part): number {
	const seed = seedOf(level);
	if (part === 'lights' && seed !== undefined) {
		return seed;
	}
	return newSeed();
}

interface Request {
	difficulties: string[];
	densities?: Record<string, number>;
	environmentName: string;
	lights: boolean;
	seed: number;
	amounts?: ExtraAmounts;
}

function optionsFor(level: Level, request: Request): GenerationOptions {
	const {
		difficulties,
		densities,
		environmentName,
		lights,
		seed,
		amounts = usualAmounts
	} = request;
	const cover = level.files.get(level.info.coverFileName);
	let coverBlob: Blob | undefined;
	if (cover !== undefined) {
		coverBlob = new Blob([cover as BlobPart]);
	}
	return {
		difficulties,
		densities,
		stage: stageInfo(environmentName).displayName,
		lights,
		seed,
		...extrasFor(amounts, { bombs: true, walls: true }),
		cover: coverBlob,
		songName: level.info.songName,
		songAuthorName: level.info.songAuthorName
	};
}

export function songFileOf(level: Level): File {
	const song = songOf(level);
	if (song === undefined) {
		throw new Error('This level has no song.');
	}
	return new File([song as BlobPart], 'song.ogg', { type: 'audio/ogg' });
}

/**
 * Generates from the level's own song. The generator lights only some of the stages; for the others it takes
 * one of these, and the lights are carried over.
 */
async function generateAgainFor(
	level: Level,
	environmentName: string,
	options: GenerationOptions,
	hooks: GenerationHooks
): Promise<{ source: Level; startSeconds: number }> {
	const generated = await generateLevel(songFileOf(level), options, hooks);
	const written = await readLevel(generated.archive, { dropOtherFiles: true });
	const source = withCarriedLights(written, written.info.environmentName, environmentName);
	return { source, startSeconds: generated.startSeconds };
}

/**
 * Generates difficulties of these densities, to be added with `addGeneratedDifficulties`. They are made
 * without lights if `model` has its own.
 */
export async function generateDifficulties(
	level: Level,
	model: Difficulty,
	{ densities, amounts }: { densities: Record<string, number>; amounts: ExtraAmounts },
	environmentName: string,
	hooks: GenerationHooks
): Promise<GeneratedDifficulties> {
	const names = difficultiesIn(densities);
	let seed = seedOf(level);
	if (seed === undefined) {
		seed = newSeed();
	}
	const options = optionsFor(level, {
		difficulties: names,
		densities,
		environmentName,
		lights: !hasLights(model),
		seed,
		amounts
	});
	const { source } = await generateAgainFor(level, environmentName, options, hooks);
	return { source, names, seed };
}

export interface GeneratedPart extends Regeneration {
	/** The difficulty as it was when the part was asked for. */
	target: Difficulty;
	source: Level;
	startSeconds: number;
	seed: number;
}

/** Undefined leaves it to the generator. */
function densitiesFor(
	difficulty: Difficulty,
	{ density = requestedDensity(difficulty) }: Regeneration
): Record<string, number> | undefined {
	if (density === undefined) {
		return undefined;
	}
	return { [difficulty.name]: density };
}

/**
 * Generates a part of the difficulty anew, to be put in with `withGeneratedPart`. New notes for a span
 * follow the style of the notes around it.
 */
export async function generatePart(
	level: Level,
	difficulty: Difficulty,
	environmentName: string,
	request: Regeneration,
	hooks: GenerationHooks
): Promise<GeneratedPart> {
	const seed = seedFor(level, request.part);
	const options = optionsFor(level, {
		difficulties: [difficulty.name],
		densities: densitiesFor(difficulty, request),
		environmentName,
		lights: request.part !== 'notes',
		seed,
		amounts: request.amounts
	});
	if (request.span !== undefined && request.part !== 'lights') {
		options.continuation = continuationOf(level, difficulty, request.span, request.density);
	}
	const generated = await generateAgainFor(level, environmentName, options, hooks);
	return { ...request, ...generated, target: difficulty, seed };
}

/** `level` may have been edited since; `difficulty` is what it now has in place of `target`. */
export function withGeneratedPart(
	level: Level,
	difficulty: Difficulty,
	generated: GeneratedPart
): Level {
	const { source, part, span, seed, density } = generated;
	const sourceDifficulty =
		source.difficulties.find((other) => sameDifficulty(other, difficulty)) ||
		source.difficulties[0];
	const result = takeOver(level, difficulty, { ...generated, sourceDifficulty });
	// The seed and the density stand for all of the notes, not for some of them.
	if (part === 'lights' || span !== undefined) {
		return result;
	}
	const seeded = withSeed(result, seed);
	if (density === undefined) {
		return seeded;
	}
	const difficulties = seeded.difficulties.map((other) => {
		if (!sameDifficulty(other, difficulty)) {
			return other;
		}
		return withRequestedDensity(other, density);
	});
	return { ...seeded, difficulties };
}
