/** Adding, copying and removing difficulties, and taking over parts of a newly generated one. */
import {
	customData,
	difficultyNames,
	emptyBeatmap,
	environmentOf,
	isRotating,
	objectsOf,
	recordOf,
	seedKey,
	seedOf,
	TempoMap,
	withEnvironmentFor,
	withRecord,
	type Beatmap,
	type Difficulty,
	type Level,
	type LevelObject
} from '#lib/level/index.ts';
import { isInSpan, type Span } from './continuation';
import { withAllowedLanes } from './laneEditing';
import { withCarriedLights } from './lightTransfer';
import { listNames, sortedByBeat, type ListName } from './operations';
import { offsetAtTempo, snappedBeat } from './tempoGrid';

function withCustomData(level: Level, data: Record<string, unknown>): Level {
	const unknown = { ...level.info.unknown, _customData: data };
	return { ...level, info: { ...level.info, unknown } };
}

export function withSeed(level: Level, seed: number): Level {
	return withCustomData(level, { ...customData(level), [seedKey]: seed });
}

/** The level with nothing in it to play: only its song and its beat grid are the generator's. */
export function emptied(level: Level): Level {
	const data = { ...customData(level) };
	delete data[seedKey];
	const difficulties = level.difficulties.map((difficulty) => ({
		...difficulty,
		beatmap: { ...emptyBeatmap(), bpmEvents: difficulty.beatmap.bpmEvents }
	}));
	return { ...withCustomData(level, data), difficulties };
}

const jumpSpeeds: Record<string, number> = {
	Easy: 10,
	Normal: 10,
	Hard: 12,
	Expert: 15,
	ExpertPlus: 17
};

export function sameDifficulty(first: Difficulty, second: Difficulty): boolean {
	return first.name === second.name && first.characteristic === second.characteristic;
}

/** The names that the level does not have yet. */
export function missingNames(level: Level, characteristic = 'Standard'): string[] {
	const taken = new Set(
		level.difficulties
			.filter((difficulty) => difficulty.characteristic === characteristic)
			.map((difficulty) => difficulty.name)
	);
	return difficultyNames.filter((name) => !taken.has(name));
}

function inOrder(difficulties: Difficulty[]): Difficulty[] {
	return difficulties.sort(
		(first, second) =>
			first.characteristic.localeCompare(second.characteristic) ||
			difficultyNames.indexOf(first.name) - difficultyNames.indexOf(second.name)
	);
}

/** Only some characteristics turn the player. Those have a stage of their own, with lights that fit. */
function inCharacteristic(
	level: Level,
	source: Difficulty,
	characteristic: string,
	environmentIndex: number
): Difficulty {
	const beatmap = withAllowedLanes(source.beatmap, characteristic);
	const same = { ...source, characteristic, beatmap };
	if (isRotating(source) === isRotating(same)) {
		return same;
	}
	const from = environmentOf(level.info, source);
	const to = environmentOf(level.info, { environmentIndex });
	const moved = { ...same, environmentIndex, beatmap: { ...beatmap, rotationEvents: [] } };
	return withCarriedLights({ ...level, difficulties: [moved] }, from, to).difficulties[0];
}

/** A new difficulty: empty, or with everything of another one. */
export function addDifficulty(
	level: Level,
	name: string,
	source?: Difficulty,
	characteristic = 'Standard'
): Level {
	const { level: staged, environmentIndex } = withEnvironmentFor(level, characteristic);
	let added: Difficulty = {
		characteristic,
		name,
		noteJumpSpeed: jumpSpeeds[name],
		noteJumpOffset: 0,
		environmentIndex,
		colorSchemeIndex: 0,
		fileName: '',
		unknown: {},
		beatmap: withRecord(emptyBeatmap(), [])
	};
	const [model] = level.difficulties;
	if (model !== undefined) {
		added.beatmap.bpmEvents = model.beatmap.bpmEvents;
		added.colorSchemeIndex = model.colorSchemeIndex;
	}
	if (source !== undefined) {
		const copied = inCharacteristic(staged, source, characteristic, environmentIndex);
		added = { ...copied, name, fileName: '' };
	}
	return { ...staged, difficulties: inOrder([...level.difficulties, added]) };
}

export function removeDifficulty(level: Level, difficulty: Difficulty): Level {
	if (level.difficulties.length === 1) {
		return level;
	}
	return { ...level, difficulties: level.difficulties.filter((other) => other !== difficulty) };
}

export type Part = 'notes' | 'lights' | 'everything';

const objectLists: ListName[] = ['notes', 'bombs', 'walls', 'arcs', 'chains'];
/** Turns of the player are no objects: what is generated or selected anew comes from where they lead. */
const replaceableLists = listNames.filter((name) => name !== 'rotationEvents');

export function listsOfPart(part: Part): ListName[] {
	if (part === 'notes') {
		return objectLists;
	}
	if (part === 'lights') {
		return replaceableLists.filter(
			(name) => !objectLists.includes(name) && name !== 'jumpSpeedEvents'
		);
	}
	return replaceableLists;
}

type Timed = LevelObject & { tailBeat?: number; duration?: number };

/** The generated level counts beats of its own tempo; this puts an object on the edited level's beats. */
function onBeats(item: Timed, convert: (beat: number) => number): Timed {
	const next = { ...item, beat: convert(item.beat) };
	if (item.tailBeat !== undefined) {
		next.tailBeat = convert(item.tailBeat);
	}
	if (item.duration !== undefined) {
		next.duration = convert(item.beat + item.duration) - next.beat;
	}
	return next;
}

export interface Takeover {
	/** The generated level and its difficulty to take from. */
	source: Level;
	sourceDifficulty: Difficulty;
	part: Part;
	/** The whole song if it is missing. */
	span?: Span;
	/** Where in the song the generated level begins. */
	startSeconds?: number;
}

/** Whether it is an arc to a note that is replaced. */
function losesEnd(item: Timed, name: ListName, isTaken: (beat: number) => boolean): boolean {
	return name === 'arcs' && item.tailBeat !== undefined && isTaken(item.tailBeat);
}

/** In the span, what the generator just wrote is on record; outside of it, what was before. */
function recordedAnew(
	before: Beatmap,
	after: Beatmap,
	beatsPerMinute: number,
	span?: Span
): Beatmap {
	const written = objectsOf(after, beatsPerMinute);
	if (span === undefined) {
		return withRecord(after, written);
	}
	const isWritten = ({ milliseconds }: { milliseconds: number }) =>
		isInSpan(milliseconds / 1000, span);
	const earlier = (recordOf(before) || []).filter((entry) => !isWritten(entry));
	return withRecord(after, [...earlier, ...written.filter(isWritten)]);
}

/** Replaces a part of a difficulty, in a span of time or over the whole song. */
export function takeOver(level: Level, target: Difficulty, takeover: Takeover): Level {
	const { source, sourceDifficulty, part, span, startSeconds = 0 } = takeover;
	const own = new TempoMap(level.info.beatsPerMinute, target.beatmap.bpmEvents);
	const other = new TempoMap(source.info.beatsPerMinute, sourceDifficulty.beatmap.bpmEvents);
	const convert = (beat: number) =>
		snappedBeat(own.beat(other.seconds(beat) + startSeconds), level.info.beatsPerMinute);
	const isTaken = (beat: number) => span === undefined || isInSpan(own.seconds(beat), span);
	let beatmap = { ...target.beatmap };
	for (const name of listsOfPart(part)) {
		const current: Timed[] = target.beatmap[name];
		const generated: Timed[] = sourceDifficulty.beatmap[name];
		const added = generated
			.map((item) => onBeats(item, convert))
			.filter((item) => isTaken(item.beat));
		const kept = current.filter((item) => !isTaken(item.beat) && !losesEnd(item, name, isTaken));
		Object.assign(beatmap, { [name]: sortedByBeat([...kept, ...added]) });
	}
	if (part !== 'lights') {
		beatmap = recordedAnew(target.beatmap, beatmap, level.info.beatsPerMinute, span);
	}
	const difficulties = level.difficulties.map((difficulty) => {
		if (difficulty !== target) {
			return difficulty;
		}
		return { ...difficulty, beatmap };
	});
	return { ...level, difficulties };
}

export function hasLights(difficulty: Difficulty): boolean {
	return listsOfPart('lights').some((name) => difficulty.beatmap[name].length > 0);
}

/**
 * A new difficulty from a generated one, on the beat grid and in the stage of `model`. Lights that
 * `model` has go to the new difficulty as they are, so that the level keeps one light show.
 */
function addGenerated(
	level: Level,
	{ source, keepsShow = true }: GeneratedDifficulties,
	name: string,
	model: Difficulty
): Level {
	const sourceDifficulty = source.difficulties.find(
		(other) => other.name === name && other.characteristic === 'Standard'
	);
	if (sourceDifficulty === undefined) {
		throw new Error(`The generator did not make ${name}.`);
	}
	let part: Part = 'everything';
	const beatmap = { ...emptyBeatmap(), bpmEvents: model.beatmap.bpmEvents };
	if (hasLights(model)) {
		part = 'notes';
		for (const list of listsOfPart('lights')) {
			Object.assign(beatmap, { [list]: model.beatmap[list] });
		}
	}
	const added: Difficulty = {
		...sourceDifficulty,
		noteJumpOffset: offsetAtTempo(
			sourceDifficulty,
			source.info.beatsPerMinute,
			level.info.beatsPerMinute
		),
		environmentIndex: model.environmentIndex,
		colorSchemeIndex: model.colorSchemeIndex,
		beatmap
	};
	if (keepsShow && model.elements !== undefined) {
		added.elements = model.elements;
	}
	const withAdded = addDifficulty(level, name, added);
	const target = withAdded.difficulties.find(
		(other) => other.name === name && other.characteristic === 'Standard'
	) as Difficulty;
	return takeOver(withAdded, target, { source, sourceDifficulty, part });
}

export interface GeneratedDifficulties {
	/** The generated level, counting beats of its own tempo. */
	source: Level;
	names: string[];
	seed: number;
	/** Whether the new ones share the show of elements that the model has. They do unless this is false. */
	keepsShow?: boolean;
}

/**
 * Adds what was generated to the level as it is now. Names that the level has by now are left alone,
 * as is everything else.
 */
export function addGeneratedDifficulties(
	level: Level,
	generated: GeneratedDifficulties,
	model: Difficulty
): Level {
	const { names, seed } = generated;
	const missing = missingNames(level);
	const wanted = names.filter((name) => missing.includes(name));
	if (wanted.length === 0) {
		return level;
	}
	const result = wanted.reduce((next, name) => addGenerated(next, generated, name, model), level);
	if (seedOf(result) !== undefined) {
		return result;
	}
	return withSeed(result, seed);
}
