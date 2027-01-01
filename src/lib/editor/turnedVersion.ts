/** Makes a 360° or 90° version of a difficulty: its notes stay, and a model adds turns of the player. */
import { chooseTurns, type GenerationHooks } from '#lib/generation/index.ts';
import { TempoMap, type Difficulty, type Level, type RotationEvent } from '#lib/level/index.ts';
import { chosenDifficulty, keyOf } from '#lib/preview/levelChoice.ts';
import { addDifficulty, missingNames, sameDifficulty } from './difficulties';
import { newSeed, songFileOf } from './generate';
import { beatOfInstant, turningInstants } from './turningInstants';

/** The Standard difficulty of the same name as the current one, or else the hardest; undefined without notes. */
export function turnableDifficulty(level: Level, { name }: Difficulty): Difficulty | undefined {
	const characteristic = 'Standard';
	const source = chosenDifficulty(level, keyOf({ characteristic, name }));
	if (source.characteristic !== characteristic || source.beatmap.notes.length === 0) {
		return undefined;
	}
	return source;
}

/** Turns for the difficulty, as it is now, to be added with `addTurnedVersion`. */
export async function generateTurns(
	level: Level,
	source: Difficulty,
	characteristic: string,
	hooks: GenerationHooks
): Promise<RotationEvent[]> {
	const { notes, bpmEvents } = source.beatmap;
	const tempo = new TempoMap(level.info.beatsPerMinute, bpmEvents);
	const instants = turningInstants(notes, tempo);
	const turning = {
		difficulty: source.name,
		isQuarter: characteristic === '90Degree',
		instants,
		seed: newSeed()
	};
	const turns = await chooseTurns(songFileOf(level), turning, hooks);
	const beats = notes.map(({ beat }) => beat).sort((first, second) => first - second);
	return turns.flatMap((degrees, index) => {
		if (degrees === 0) return [];
		return [{ beat: beatOfInstant(beats, instants[index][0], tempo), late: 0, degrees }];
	});
}

/** The same level if it has such a difficulty by now. */
export function addTurnedVersion(
	level: Level,
	source: Difficulty,
	characteristic: string,
	rotationEvents: RotationEvent[]
): Level {
	const { name } = source;
	if (!missingNames(level, characteristic).includes(name)) {
		return level;
	}
	const added = addDifficulty(level, name, source, characteristic);
	const difficulties = added.difficulties.map((difficulty) => {
		if (!sameDifficulty(difficulty, { ...source, characteristic })) {
			return difficulty;
		}
		return { ...difficulty, beatmap: { ...difficulty.beatmap, rotationEvents } };
	});
	return { ...added, difficulties };
}
