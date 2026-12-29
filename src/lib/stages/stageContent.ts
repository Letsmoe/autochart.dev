/**
 * What a saved stage holds: the stage of the game, the colours and the light elements as they are when a song
 * begins. Cues and members that come later belong to the song's times and are left out.
 */
import {
	copyCount,
	isNamedPath,
	isPath,
	memberId,
	pointsOf,
	type Cue,
	type ElementGroup,
	type ElementShow,
	type Member,
	type Thing
} from '#lib/elements/model.ts';
import { parseShow, writtenShow } from '#lib/elements/parse.ts';
import { showOf } from '#lib/elements/showFiles.ts';
import { withContents } from '#lib/editor/showEditing.ts';
import { LevelError } from '#lib/level/errors.ts';
import type { Difficulty, Level } from '#lib/level/index.ts';
import { previewContent } from '#lib/preview/levelChoice.ts';
import { stages } from '#lib/preview/stages/catalog.ts';
import { stageLimits } from '#lib/shared/stages.ts';

export const stageColorNames = [
	'saberLeft',
	'saberRight',
	'environmentLeft',
	'environmentRight',
	'boostLeft',
	'boostRight',
	'obstacle'
] as const;

export type StageColorName = (typeof stageColorNames)[number];
export type StageColors = Record<StageColorName, string>;

export interface StageContent {
	environmentName: string;
	colors: StageColors;
	show: ElementShow;
}

export class StageError extends Error {}

const unreadable = 'This stage cannot be saved.';
const colorPattern = /^#[0-9a-f]{6}$/;

function isAtStart({ beat }: { beat: number }): boolean {
	return beat <= 0;
}

/** Members that join later are left out; those that leave later stay. */
function startingMembers(members: Member[]): Member[] {
	return members.flatMap((member) => {
		if (typeof member === 'string') {
			return [member];
		}
		const { from = 0 } = member;
		if (from > 0) {
			return [];
		}
		return [member.id];
	});
}

function timedMemberCount(groups: ElementGroup[]): number {
	const members = groups.flatMap((group) => group.members);
	return members.filter((member) => typeof member !== 'string').length;
}

function isAboveZero(value: NonNullable<Cue['brightness']>, paths: ElementShow['paths']): boolean {
	if (!isPath(value) && !isNamedPath(value)) {
		return value > 0;
	}
	return pointsOf(value, paths).some((point) => Number(point[1]) > 0);
}

/** Whether there is anything to see of it without the cues that come later. */
function isSeen({ brightness = 1, cues = [] }: Thing, paths: ElementShow['paths']): boolean {
	const values = cues
		.filter(isAtStart)
		.map((cue) => cue.brightness)
		.filter((value) => value !== undefined);
	if (values.length === 0) {
		return brightness > 0;
	}
	return values.some((value) => isAboveZero(value, paths));
}

function withStartingCues<Owner extends Thing>(thing: Owner): Owner {
	if (thing.cues === undefined) {
		return thing;
	}
	const cues = thing.cues.filter(isAtStart);
	const next: Owner = { ...thing, cues };
	if (cues.length === 0) {
		delete next.cues;
	}
	return next;
}

/** A group only holds what stands above it, so one pass finds those that are left without members. */
function filledGroups(groups: ElementGroup[], elementIds: string[]): ElementGroup[] {
	const kept = new Set(elementIds);
	return groups.flatMap((group) => {
		const members = group.members.filter((member) => kept.has(memberId(member)));
		if (members.length === 0) {
			return [];
		}
		kept.add(group.id);
		return [{ ...group, members }];
	});
}

function namedPaths(things: object[], paths: ElementShow['paths']): ElementShow['paths'] {
	const used = things
		.flatMap((thing) => Object.values(thing as Record<string, unknown>))
		.filter(isNamedPath)
		.map(({ path }) => path);
	return Object.fromEntries(Object.entries(paths).filter(([name]) => used.includes(name)));
}

function cueCount({ elements, groups, stage }: ElementShow): number {
	const things: Thing[] = [...elements, ...groups];
	return things.reduce((sum, { cues = [] }) => sum + cues.length, stage.length);
}

/** The show as it is when a song begins, and how much of it had to stay out. */
export function openingShow(show: ElementShow): { show: ElementShow; leftOut: number } {
	const groups = show.groups.map((group) => ({
		...group,
		members: startingMembers(group.members)
	}));
	const started = { ...show, groups };
	const things: Thing[] = [...show.elements, ...groups];
	const unseen = things.filter((thing) => !isSeen(thing, show.paths));
	// A hidden group hides all that is in it
	const hidden = withContents(
		started,
		unseen.map(({ id }) => id)
	);
	const elements = show.elements.filter(({ id }) => !hidden.has(id)).map(withStartingCues);
	const kept = filledGroups(
		groups.filter(({ id }) => !hidden.has(id)).map(withStartingCues),
		elements.map(({ id }) => id)
	);
	const stage = show.stage.filter(isAtStart);
	const cues = [...elements, ...kept].flatMap((thing) => thing.cues || []);
	const result = {
		elements,
		groups: kept,
		stage,
		paths: namedPaths([...cues, ...stage], show.paths)
	};
	const thingsLeftOut = things.length - elements.length - kept.length;
	const leftOut = thingsLeftOut + cueCount(show) - cueCount(result) + timedMemberCount(show.groups);
	return { show: result, leftOut };
}

export function colorsOf(colors: Record<StageColorName, string>): StageColors {
	const entries = stageColorNames.map((name) => [name, colors[name]]);
	return Object.fromEntries(entries) as StageColors;
}

/** The stage of a difficulty, as far as it works with every song. */
export function savedStageOf(
	level: Level,
	difficulty: Difficulty
): { content: StageContent; leftOut: number } {
	const { environmentName, colors } = previewContent(level, difficulty);
	const { show, leftOut } = openingShow(showOf(difficulty));
	return { content: { environmentName, colors: colorsOf(colors), show }, leftOut };
}

/** As it is stored and sent. */
export function writtenStage({ environmentName, colors, show }: StageContent): string {
	return JSON.stringify({ environmentName, colors, show: writtenShow(show) });
}

/** A stage as the site sends it, which has checked it before. */
export function readStage(text: string): StageContent {
	const { environmentName, colors, show } = JSON.parse(text) as Omit<StageContent, 'show'> & {
		show: unknown;
	};
	return { environmentName, colors, show: parseShow(show) };
}

function parseColors(value: unknown): StageColors {
	if (typeof value !== 'object' || value === null) {
		throw new StageError(unreadable);
	}
	const colors = colorsOf(value as StageColors);
	const isColor = (color: unknown) => typeof color === 'string' && colorPattern.test(color);
	if (!Object.values(colors).every(isColor)) {
		throw new StageError(unreadable);
	}
	return colors;
}

function parseEnvironment(value: unknown): string {
	const found = stages.find((stage) => stage.environmentName === value);
	if (found === undefined) {
		throw new StageError('There is no such stage in the game.');
	}
	return found.environmentName;
}

function parseStageShow(value: unknown): ElementShow {
	try {
		return parseShow(value);
	} catch (failure) {
		if (failure instanceof LevelError) {
			throw new StageError(failure.message);
		}
		throw failure;
	}
}

function assertWithinLimits(show: ElementShow): void {
	if (show.elements.length === 0) {
		throw new StageError('A stage needs elements that are there when the song begins.');
	}
	const copies = show.elements.reduce((sum, element) => sum + copyCount(element), 0);
	if (copies > stageLimits.copies) {
		const most = stageLimits.copies.toLocaleString('en');
		throw new StageError(`A saved stage has at most ${most} elements, copies included.`);
	}
}

function parseJson(text: string): Record<string, unknown> {
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch {
		throw new StageError(unreadable);
	}
	if (typeof value !== 'object' || value === null) {
		throw new StageError(unreadable);
	}
	return value as Record<string, unknown>;
}

function assertSize(text: string): void {
	if (new TextEncoder().encode(text).length > stageLimits.contentBytes) {
		throw new StageError('This stage is too large to save.');
	}
}

/** Reads an untrusted stage. Throws `StageError`. */
export function parseStage(text: string): StageContent {
	assertSize(text);
	const value = parseJson(text);
	const show = parseStageShow(value.show);
	if (openingShow(show).leftOut > 0) {
		throw new StageError('A stage cannot hold what belongs to the times of a song.');
	}
	assertWithinLimits(show);
	return {
		environmentName: parseEnvironment(value.environmentName),
		colors: parseColors(value.colors),
		show
	};
}

/** The uploaded shapes of a stage, and how many copies of each it shows. */
export function shapeCopies({ elements }: ElementShow): Map<string, number> {
	const copies = new Map<string, number>();
	for (const element of elements) {
		const { kind, shape } = element;
		if (kind !== 'uploaded' || shape === undefined) {
			continue;
		}
		copies.set(shape, (copies.get(shape) || 0) + copyCount(element));
	}
	return copies;
}
