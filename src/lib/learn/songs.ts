/** The music of the lessons, composed here. `tools/makeLessonMusic.ts` turns it into sound. */

export type SongId = 'pulse' | 'duet' | 'breathe' | 'corridor' | 'glide' | 'shine' | 'yourTurn';

export interface Tone {
	beat: number;
	/** MIDI number. */
	pitch: number;
	beats: number;
}

export interface Song {
	id: SongId;
	title: string;
	beatsPerMinute: number;
	beats: number;
	kick: number[];
	snare: number[];
	hat: number[];
	crash: number[];
	bass: Tone[];
	chords: Tone[];
	lead: Tone[];
}

export const beatsPerBar = 4;

/** Root and third of Am, F, C and G. */
const progression = [
	{ root: 45, third: 3 },
	{ root: 41, third: 4 },
	{ root: 48, third: 4 },
	{ root: 43, third: 4 }
];

type Part = 'count' | 'groove' | 'quiet' | 'roll' | 'end';

/** Offsets within a bar, with the pitch above the chord's root. */
type Motif = [offset: number, above: number, beats: number][];

interface Recipe {
	id: SongId;
	title: string;
	beatsPerMinute: number;
	bars: Part[];
	/** Taken in turn by the bars that play. */
	motifs: Motif[];
	crashes: number[];
}

const halves = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5];
const rollOffsets = [0, 0.5, 1, 1.5, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75];
const melodyOctaves = 24;

const drums: Record<Part, { kick: number[]; snare: number[]; hat: number[] }> = {
	count: { kick: [], snare: [], hat: [0, 1, 2, 3] },
	groove: { kick: [0, 2], snare: [1, 3], hat: halves },
	quiet: { kick: [0], snare: [], hat: [1, 2, 3] },
	roll: { kick: [0], snare: rollOffsets, hat: [] },
	end: { kick: [0], snare: [], hat: [] }
};

function emptySong({ id, title, beatsPerMinute, bars }: Recipe): Song {
	const beats = bars.length * beatsPerBar;
	const silence = { kick: [], snare: [], hat: [], crash: [], bass: [], chords: [], lead: [] };
	return { id, title, beatsPerMinute, beats, ...silence };
}

function addDrums(song: Song, part: Part, start: number): void {
	const offsets = drums[part];
	song.kick.push(...offsets.kick.map((offset) => start + offset));
	song.snare.push(...offsets.snare.map((offset) => start + offset));
	song.hat.push(...offsets.hat.map((offset) => start + offset));
}

function addHarmony(song: Song, part: Part, start: number, bar: number): void {
	if (part === 'count') {
		return;
	}
	const { root, third } = progression[(bar - 1) % progression.length];
	for (const above of [0, third, 7]) {
		song.chords.push({ beat: start, pitch: root + 12 + above, beats: beatsPerBar });
	}
	if (part === 'quiet' || part === 'end') {
		return;
	}
	for (const offset of [0, 1.5, 2, 3]) {
		song.bass.push({ beat: start + offset, pitch: root - 12, beats: 0.45 });
	}
}

function addMelody(song: Song, motif: Motif, start: number, root: number): void {
	for (const [offset, above, beats] of motif) {
		song.lead.push({ beat: start + offset, pitch: root + melodyOctaves + above, beats });
	}
}

function compose(recipe: Recipe): Song {
	const song = emptySong(recipe);
	let played = 0;
	recipe.bars.forEach((part, bar) => {
		const start = bar * beatsPerBar;
		addDrums(song, part, start);
		addHarmony(song, part, start, bar);
		if (part !== 'groove' && part !== 'roll') {
			return;
		}
		const motif = recipe.motifs[played % recipe.motifs.length];
		played++;
		addMelody(song, motif, start, progression[(bar - 1) % progression.length].root);
	});
	song.crash.push(...recipe.crashes);
	return song;
}

const fourBars: Part[] = ['count', 'groove', 'groove', 'groove', 'groove', 'end'];

const steady: Motif[] = [
	[
		[0, 0, 0.9],
		[1, 3, 0.9],
		[2, 7, 0.9],
		[3, 3, 0.9]
	],
	[
		[0, 7, 1.4],
		[1.5, 5, 0.5],
		[2, 4, 1.8]
	]
];

/** Away from the drums, so that the two can be told apart. */
const syncopated: Motif[] = [
	[
		[0, 7, 0.4],
		[0.5, 12, 0.9],
		[1.5, 10, 0.9],
		[2.5, 7, 1.2]
	],
	[
		[0, 3, 1.4],
		[1.5, 7, 0.4],
		[2, 5, 1.4],
		[3.5, 3, 0.4]
	]
];

const held: Motif[] = [
	[
		[0, 7, 2],
		[2, 12, 2]
	]
];

const recipes: Recipe[] = [
	{
		id: 'pulse',
		title: 'Pulse',
		beatsPerMinute: 100,
		bars: fourBars,
		motifs: steady,
		crashes: [4]
	},
	{
		id: 'duet',
		title: 'Duet',
		beatsPerMinute: 100,
		bars: fourBars,
		motifs: syncopated,
		crashes: [4]
	},
	{
		id: 'breathe',
		title: 'Breathe',
		beatsPerMinute: 110,
		bars: ['count', 'groove', 'groove', 'quiet', 'quiet', 'groove', 'groove', 'end'],
		motifs: steady,
		crashes: [4, 20]
	},
	{
		id: 'corridor',
		title: 'Corridor',
		beatsPerMinute: 100,
		bars: fourBars,
		motifs: [[[0, 0, 1.5]], [[2, 7, 1.5]]],
		crashes: [4]
	},
	{
		id: 'glide',
		title: 'Glide',
		beatsPerMinute: 100,
		bars: ['count', 'groove', 'groove', 'groove', 'roll', 'end'],
		motifs: held,
		crashes: [4, 20]
	},
	{
		id: 'shine',
		title: 'Shine',
		beatsPerMinute: 110,
		bars: fourBars,
		motifs: syncopated,
		crashes: [4, 12]
	},
	{
		id: 'yourTurn',
		title: 'Your Turn',
		beatsPerMinute: 112,
		bars: [
			'count',
			...Array<Part>(4).fill('groove'),
			'quiet',
			'quiet',
			...Array<Part>(3).fill('groove'),
			'roll',
			...Array<Part>(4).fill('groove'),
			'end'
		],
		motifs: [...steady, ...syncopated],
		crashes: [4, 28, 44]
	}
];

export const songs = Object.fromEntries(
	recipes.map((recipe) => [recipe.id, compose(recipe)])
) as Record<SongId, Song>;

export function drumBeats(song: Song): number[] {
	return [...new Set([...song.kick, ...song.snare, ...song.crash])].sort(
		(first, second) => first - second
	);
}

export function melodyBeats(song: Song): number[] {
	return song.lead.map((tone) => tone.beat);
}

export function songAddress(id: SongId): string {
	return `/learn/${id}.ogg`;
}
