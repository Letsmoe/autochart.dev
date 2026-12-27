/** What a level's page shows about it. */
import type { Beatmap, Difficulty, Level } from './model';
import { oggDurationSeconds } from './ogg';
import { TempoMap } from './timing';

export interface DifficultySummary {
	characteristic: string;
	name: string;
	notes: number;
	bombs: number;
	walls: number;
	arcs: number;
	chains: number;
	/** A light group event counts once, however many steps it has. */
	lightEvents: number;
	/** Over the time from the first note to the last. */
	notesPerSecond: number;
}

export interface LevelSummary {
	songName: string;
	songAuthorName: string;
	levelAuthorName: string;
	beatsPerMinute: number;
	durationSeconds: number;
	environmentName: string;
	difficulties: DifficultySummary[];
}

function lightEventCount(beatmap: Beatmap): number {
	return (
		beatmap.basicEvents.length +
		beatmap.boostEvents.length +
		beatmap.colorGroups.length +
		beatmap.rotationGroups.length +
		beatmap.translationGroups.length
	);
}

function lastNoteSeconds(level: Level, difficulty: Difficulty): number {
	const tempo = new TempoMap(level.info.beatsPerMinute, difficulty.beatmap.bpmEvents);
	const lastBeat = difficulty.beatmap.notes.reduce((last, note) => Math.max(last, note.beat), 0);
	return tempo.seconds(lastBeat);
}

export function songDurationSeconds(level: Level): number {
	const song = level.files.get(level.info.songFileName);
	if (song !== undefined && oggDurationSeconds(song) > 0) {
		return oggDurationSeconds(song);
	}
	return level.difficulties.reduce(
		(longest, difficulty) => Math.max(longest, lastNoteSeconds(level, difficulty)),
		0
	);
}

function summarizeDifficulty(
	level: Level,
	difficulty: Difficulty,
	durationSeconds: number
): DifficultySummary {
	const { beatmap } = difficulty;
	const tempo = new TempoMap(level.info.beatsPerMinute, beatmap.bpmEvents);
	const beats = beatmap.notes.map((note) => note.beat).sort((first, second) => first - second);
	let playedSeconds = durationSeconds;
	if (beats.length > 1) {
		playedSeconds = tempo.seconds(beats[beats.length - 1]) - tempo.seconds(beats[0]);
	}
	let notesPerSecond = 0;
	if (playedSeconds > 0) {
		notesPerSecond = Math.round((beats.length / playedSeconds) * 100) / 100;
	}
	return {
		characteristic: difficulty.characteristic,
		name: difficulty.name,
		notes: beatmap.notes.length,
		bombs: beatmap.bombs.length,
		walls: beatmap.walls.length,
		arcs: beatmap.arcs.length,
		chains: beatmap.chains.length,
		lightEvents: lightEventCount(beatmap),
		notesPerSecond
	};
}

export function summarizeLevel(level: Level): LevelSummary {
	const durationSeconds = songDurationSeconds(level);
	const { info } = level;
	return {
		songName: info.songName,
		songAuthorName: info.songAuthorName,
		levelAuthorName: info.levelAuthorName,
		beatsPerMinute: info.beatsPerMinute,
		durationSeconds,
		environmentName: info.environmentName,
		difficulties: level.difficulties.map((difficulty) =>
			summarizeDifficulty(level, difficulty, durationSeconds)
		)
	};
}
