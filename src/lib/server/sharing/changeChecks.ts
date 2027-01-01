/**
 * Whether a change leaves a level that can be written, read and played. Only what the change touched is looked
 * at, since a large level is changed many times a second.
 */
import { LevelError } from '#lib/level/errors.ts';
import { difficultyNames, emptyBeatmap, type Beatmap, type Level } from '#lib/level/index.ts';
import { readInfoV2, writeInfo } from '#lib/level/info.ts';
import { withDecodedPlaces, withEncodedPlaces } from '#lib/level/mappingExtensions.ts';
import { withoutLocalPaths } from '#lib/level/personal.ts';
import { withoutPictureTags } from '#lib/level/pictureTags.ts';
import { readV3 } from '#lib/level/readV3.ts';
import { writeV3 } from '#lib/level/writeV3.ts';
import { withCheckedSaber } from '#lib/elements/levelData.ts';
import type { ElementShow, Thing } from '#lib/elements/model.ts';
import { checkThings } from '#lib/elements/parse.ts';
import { listNames, listOf } from '#lib/editor/operations.ts';
import { thingsOf } from '#lib/editor/showEditing.ts';
import { isSame } from '#lib/sharing/json.ts';
import type { Operation } from '#lib/sharing/operations.ts';
import { currentValue, type SharedLevel } from '#lib/sharing/sharedLevel.ts';
import { idOfEntry } from '#lib/sharing/marks.ts';

const mostDifficulties = 30;
/** As many as a level that is read may have. */
const longestList = 200_000;
const largestCover = 1_500_000;
const longestText = 1000;
const thingFields = new Set([
	'id',
	'kind',
	'position',
	'rotation',
	'scale',
	'brightness',
	'glow',
	'cues',
	'look',
	'color',
	'channels',
	'arrangement',
	'mirror',
	'motion',
	'shape',
	'find',
	'where',
	'duplicates',
	'relit',
	'members',
	'pivot',
	'order',
	'seed'
]);

function refuse(): never {
	throw new LevelError('A change does not fit the format of levels.');
}

/** As it is after being written to a file and read again. */
function readAgain<Content>(content: Content): Content {
	return JSON.parse(JSON.stringify(content)) as Content;
}

/** Fields that name a folder on somebody's PC must not reach the others. */
export function assertImpersonal(operations: Operation[]): void {
	const content = { operations };
	if (!isSame(withoutLocalPaths(content), content)) {
		throw new LevelError('A change names a folder on your computer.');
	}
}

function changedPart(before: Beatmap | undefined, after: Beatmap): Beatmap {
	const part = { ...emptyBeatmap(), bpmEvents: after.bpmEvents, unknown: after.unknown };
	for (const name of listNames) {
		const list = listOf(after, name);
		if (list.length > longestList) {
			throw new LevelError('A difficulty has too many objects.');
		}
		if (before === undefined || listOf(before, name) !== list) {
			const known = new Set(before && listOf(before, name));
			Object.assign(part, { [name]: list.filter((item) => !known.has(item)) });
		}
	}
	return part;
}

function checkBeatmap(before: Beatmap | undefined, after: Beatmap): void {
	const part = changedPart(before, after);
	const written = readAgain(writeV3(withEncodedPlaces(part)));
	const read = withDecodedPlaces(readV3(written));
	const isSameLists = [...listNames, 'bpmEvents' as const].every((name) =>
		isSame(read[name], part[name])
	);
	if (!isSameLists) {
		refuse();
	}
}

function checkInfo({ info, difficulties }: Level): void {
	const read = readInfoV2(readAgain(writeInfo(info, difficulties)));
	const names = ['songName', 'songSubName', 'songAuthorName', 'levelAuthorName'] as const;
	const isFaithful = names.every((name) => read.info[name] === info[name]);
	const isShort = names.every((name) => info[name].length <= longestText);
	if (!isFaithful || !isShort || !(info.beatsPerMinute > 0)) {
		refuse();
	}
	const written = { ...info, environmentNames: read.info.environmentNames };
	if (!isSame(read.info, written)) {
		refuse();
	}
	withCheckedSaber(info);
	checkEntries(difficulties, read.entries);
}

function checkEntries(difficulties: Level['difficulties'], entries: object[]): void {
	if (difficulties.length > mostDifficulties) {
		throw new LevelError('The level has too many difficulties.');
	}
	const written = difficulties.map((difficulty) => {
		return { ...difficulty, beatmap: undefined, elements: undefined };
	});
	const isKnown = written.every((entry) => entries.some((read) => isSame(read, entry)));
	if (!isKnown || !written.every(({ name }) => difficultyNames.includes(name))) {
		refuse();
	}
}

function checkShow(before: ElementShow | undefined, after: ElementShow): void {
	const things = thingsOf(after);
	const known = new Set<Thing>();
	if (before !== undefined && before.paths === after.paths) {
		thingsOf(before).forEach((thing) => known.add(thing));
	}
	const changed = things.filter((thing) => !known.has(thing));
	const hasOnlyKnownFields = changed.every((thing) =>
		Object.keys(thing).every((name) => thingFields.has(name))
	);
	if (!hasOnlyKnownFields) {
		refuse();
	}
	checkThings(after, new Set(changed));
}

function checkCover(cover: string, { files, info }: Level): void {
	const picture = files.get(info.coverFileName);
	if (cover === '') {
		return;
	}
	if (picture === undefined || picture.length > largestCover || !withoutPictureTags(picture)) {
		throw new LevelError('The cover of a level must be a JPEG or PNG picture.');
	}
}

function formerOf(before: SharedLevel | undefined, list: string, entry: object): unknown {
	if (before === undefined) {
		return undefined;
	}
	return currentValue(before, [list, idOfEntry(entry)]);
}

/** Throws LevelError if the level may not become what the change made of it. */
export function checkChange(before: SharedLevel | undefined, after: SharedLevel): void {
	const { level, tree } = after;
	const old = before?.tree;
	if (old?.info !== tree.info || old.difficulties !== tree.difficulties) {
		checkInfo(level);
	}
	if (old?.cover !== tree.cover) {
		checkCover(tree.cover, level);
	}
	for (const difficulty of tree.difficulties) {
		const former = formerOf(before, 'difficulties', difficulty) as typeof difficulty | undefined;
		if (former?.beatmap !== difficulty.beatmap) {
			checkBeatmap(former?.beatmap, difficulty.beatmap);
		}
	}
	for (const show of tree.shows) {
		const former = formerOf(before, 'shows', show) as ElementShow | undefined;
		if (former !== show) {
			checkShow(former, show);
		}
	}
}
