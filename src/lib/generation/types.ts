/** Column, row and cut direction, or null while the hand rests. */
export type GivenNote = [number, number, number] | null;

export interface GivenInstant {
	seconds: number;
	left: GivenNote;
	right: GivenNote;
}

/** As the module reads it: a frame of 10 ms from the start, then the left and the right note. */
export type InstantInFrames = [number, GivenNote, GivenNote];

/** Writing notes only for a span of the song, in the style of the given ones around it. */
export interface Continuation {
	firstSeconds: number;
	endSeconds: number;
	/** The notes outside the span, in time order, at most one per hand and moment. */
	given: GivenInstant[];
	/** Moments with notes per second; the difficulty's own if missing. */
	instantsPerSecond?: number;
}

/** From -1 for hardly any to 1 for many; 0 leaves it to the model. */
export interface ExtraAmounts {
	arcs: number;
	chains: number;
}

export interface GenerationOptions {
	/** Easy, Normal, Hard, Expert or ExpertPlus. */
	difficulties: string[];
	/** Moments with notes per second by difficulty, see `density.ts`; the difficulty's own if missing. */
	densities?: Record<string, number>;
	/** The generator's name of a stage, such as "Big Mirror"; the one fitting the song if missing. */
	stage?: string;
	lights: boolean;
	/** The same seed gives a song the same notes again, whatever its stage, lights and extras. */
	seed?: number;
	extras: { arcs: boolean; chains: boolean; bombs: boolean; walls: boolean };
	amounts?: ExtraAmounts;
	cover?: Blob;
	songName?: string;
	songAuthorName?: string;
	/** Finds the beat and writes a level with a single note, without loading what writes notes and lights. */
	onlyBeat?: boolean;
	/** The whole song is written if it is missing. */
	continuation?: Continuation;
}

/** A finished difficulty that is to turn the player. */
export interface TurningOptions {
	/** Easy, Normal, Hard, Expert or ExpertPlus. */
	difficulty: string;
	/** For a 90° difficulty instead of a 360° one. */
	isQuarter: boolean;
	/** In time order. */
	instants: InstantInFrames[];
	/** The same seed gives the same turns again. */
	seed: number;
}

export interface GenerationProgress {
	stage: string;
	/** From 0 to 1; downloading the model counts on its own. */
	fraction: number;
}

export interface GeneratedLevel {
	/** A level zip: Info.dat, one difficulty file each, song.egg and the cover. */
	archive: Uint8Array;
	/** Where in the song the level's beat 0 lies: later than 0 if only a part of the song was heard. */
	startSeconds: number;
	/** The beats the model hears, in seconds from the song's start. */
	beatTimes: number[];
	/** How long each step of generating took. */
	seconds: Record<string, number>;
}
