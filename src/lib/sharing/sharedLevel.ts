/**
 * A level that several people edit, in two forms: as the editor has it, and as a tree in which every object has
 * an id and light shows stand next to the difficulties that use them. The cover belongs to it; the song does
 * not, since it never changes.
 */
import { isEmptyShow, type ElementShow, type Member, memberId } from '#lib/elements/model.ts';
import { LevelError } from '#lib/level/errors.ts';
import type { Difficulty, Level, LevelInfo } from '#lib/level/index.ts';
import { retimeTo, tempoOf } from '#lib/editor/tempoGrid.ts';
import { valueAt, withOperations } from './applying';
import { bytesOf, textOf } from './base64';
import { differences, markAll, sortAll } from './differences';
import { withEarlierPackedTurns } from './earlierLevels';
import {
	entriesById,
	idOfEntry,
	markOf,
	newMarkId,
	setMark,
	sortEntries,
	type Entry,
	type Mark
} from './marks';
import type { Operation, PathOperation, Tempo, TempoOperation } from './operations';
import { packed, unpacked } from './packing';
import { levelShape } from './shapes';

type SharedDifficulty = Omit<Difficulty, 'elements'> & { showId: string };

interface LevelTree {
	info: LevelInfo;
	/** In base64, or empty. */
	cover: string;
	shows: ElementShow[];
	difficulties: SharedDifficulty[];
}

export interface SharedLevel {
	readonly level: Level;
	readonly tree: LevelTree;
}

export interface LevelChange {
	operations: Operation[];
	shared: SharedLevel;
}

const known = new WeakMap<Level, SharedLevel>();
const treeForms = new WeakMap<Difficulty, SharedDifficulty>();
const levelForms = new WeakMap<SharedDifficulty, Difficulty>();
const coverTexts = new WeakMap<Uint8Array, string>();

function keep(level: Level, tree: LevelTree): SharedLevel {
	const shared = { level, tree };
	known.set(level, shared);
	return shared;
}

/** The shared form of a state of the level that was made by one of the functions below. */
export function sharedFormOf(level: Level): SharedLevel | undefined {
	return known.get(level);
}

function coverOf({ files, info }: Level): string {
	const cover = files.get(info.coverFileName);
	if (cover === undefined) {
		return '';
	}
	const text = coverTexts.get(cover) || textOf(cover);
	coverTexts.set(cover, text);
	return text;
}

function newShow(show: ElementShow | undefined): ElementShow {
	return show || { elements: [], groups: [], paths: {}, stage: [] };
}

/**
 * Which show of the tree each difficulty has. A show that was edited is still the same one, unless other
 * difficulties go on with it as it was: then those that have the edited one get a new one.
 */
class ShowIds {
	readonly shows = new Map<string, ElementShow>();
	private readonly ids = new Map<ElementShow | string, string>();

	constructor(private readonly before: LevelTree) {}

	private previousId(difficulty: Difficulty): string {
		const id = markOf(difficulty)?.id || '';
		const previous = entriesById(this.before.difficulties).get(id) as SharedDifficulty | undefined;
		return previous?.showId || '';
	}

	private previousShow(id: string): ElementShow | undefined {
		return entriesById(this.before.shows).get(id) as ElementShow | undefined;
	}

	/** Difficulties without a show share the empty one if they shared one before. */
	private keyOf(difficulty: Difficulty): ElementShow | string {
		return difficulty.elements || `empty/${this.previousId(difficulty)}`;
	}

	private give(key: ElementShow | string, id: string, show: ElementShow): void {
		this.ids.set(key, id);
		this.shows.set(id, show);
	}

	/** The id under which the difficulty has its show already, if that is as it was. */
	private unchangedId(difficulty: Difficulty): string | undefined {
		const { elements } = difficulty;
		if (elements === undefined) {
			const id = this.previousId(difficulty);
			const show = this.previousShow(id);
			if (show !== undefined && isEmptyShow(show)) {
				return id;
			}
			return undefined;
		}
		const id = markOf(elements)?.id;
		if (id !== undefined && this.previousShow(id) === elements) {
			return id;
		}
		return undefined;
	}

	private giveUnchanged(difficulty: Difficulty): void {
		const id = this.unchangedId(difficulty);
		if (id !== undefined) {
			this.give(this.keyOf(difficulty), id, this.previousShow(id) as ElementShow);
		}
	}

	private giveChanged(difficulty: Difficulty): void {
		const key = this.keyOf(difficulty);
		if (this.ids.has(key)) {
			return;
		}
		let id = this.previousId(difficulty);
		if (id === '' || this.shows.has(id)) {
			id = newMarkId();
		}
		// Their order means nothing, so the ids decide
		this.give(key, id, setMark(newShow(difficulty.elements), { id, order: 0 }));
	}

	assign(difficulties: Difficulty[]): string[] {
		difficulties.forEach((difficulty) => this.giveUnchanged(difficulty));
		difficulties.forEach((difficulty) => this.giveChanged(difficulty));
		return difficulties.map((difficulty) => this.ids.get(this.keyOf(difficulty)) as string);
	}
}

function treeDifficulty(difficulty: Difficulty, showId: string): SharedDifficulty {
	const made = treeForms.get(difficulty);
	if (made?.showId === showId) {
		return made;
	}
	const result: SharedDifficulty & { elements?: ElementShow } = { ...difficulty, showId };
	delete result.elements;
	treeForms.set(difficulty, result);
	return result;
}

function treeOf(level: Level, before: LevelTree): LevelTree {
	const shows = new ShowIds(before);
	const ids = shows.assign(level.difficulties);
	return {
		info: level.info,
		cover: coverOf(level),
		shows: sortEntries([...shows.shows.values()], false) as ElementShow[],
		difficulties: level.difficulties.map((difficulty, index) =>
			treeDifficulty(difficulty, ids[index])
		)
	};
}

/** Everything a new show needs has to be there before a difficulty has it. */
function inWorkingOrder(operations: PathOperation[]): PathOperation[] {
	const isLate = ({ kind, path }: PathOperation) => kind === 'remove' && path[0] === 'shows';
	return [
		...operations.filter(({ path }) => path[0] === 'shows').filter((one) => !isLate(one)),
		...operations.filter(({ path }) => path[0] !== 'shows'),
		...operations.filter(isLate)
	];
}

type Pairs = [SharedDifficulty, Difficulty][];

function pairsOf(level: Level, tree: LevelTree): Pairs {
	return tree.difficulties.map((shared, index) => [shared, level.difficulties[index]]);
}

/** Gives the difficulties of the level the ids that those of the tree got, and puts them into the same order. */
function withMarks(level: Level, tree: LevelTree, pairs: Pairs): SharedLevel {
	for (const [shared, difficulty] of pairs) {
		setMark(difficulty, markOf(shared) as Mark);
		levelForms.set(shared, difficulty);
	}
	const isInOrder = tree.difficulties.every((shared, index) => shared === pairs[index][0]);
	if (isInOrder) {
		return keep(level, tree);
	}
	const shows = entriesById(tree.shows);
	const difficulties = tree.difficulties.map((shared) =>
		levelDifficulty(shared, shows.get(shared.showId) as ElementShow | undefined)
	);
	return keep({ ...level, difficulties }, tree);
}

/** For a level that was not shared until now. */
export function shareLevel(level: Level): SharedLevel {
	const nothing = { info: level.info, cover: '', shows: [], difficulties: [] };
	const tree = treeOf(level, nothing);
	const paired = pairsOf(level, tree);
	markAll(levelShape, tree);
	return withMarks(level, tree, paired);
}

/**
 * What was done to the level by the editor, whose functions leave unchanged parts as they are. The level of the
 * result is the given one, unless its difficulties had to change places.
 */
export function changeBetween(before: SharedLevel, level: Level): LevelChange {
	if (before.level === level) {
		return { operations: [], shared: before };
	}
	const tree = treeOf(level, before.tree);
	const paired = pairsOf(level, tree);
	const operations = inWorkingOrder(differences(levelShape, before.tree, tree));
	return { operations, shared: withMarks(level, tree, paired) };
}

function levelDifficulty(shared: SharedDifficulty, show: ElementShow | undefined): Difficulty {
	const made = levelForms.get(shared);
	const hasShow = show !== undefined && !isEmptyShow(show);
	if (made !== undefined && (made.elements === show || (!hasShow && !made.elements))) {
		return made;
	}
	const result: Difficulty & { showId?: string } = { ...shared };
	delete result.showId;
	if (hasShow) {
		result.elements = show;
	}
	levelForms.set(shared, result);
	treeForms.set(result, shared);
	return result;
}

/** `former` has the song, and the cover if that is the same. */
function filesOf(tree: LevelTree, former: Level, formerCover: string): Level['files'] {
	const { coverFileName, songFileName } = former.info;
	const isSameCover = tree.cover === formerCover && tree.info.coverFileName === coverFileName;
	if (isSameCover) {
		return former.files;
	}
	const files = new Map<string, Uint8Array>();
	const song = former.files.get(songFileName);
	if (song !== undefined) {
		files.set(tree.info.songFileName, song);
	}
	if (tree.cover !== '') {
		const cover = bytesOf(tree.cover);
		coverTexts.set(cover, tree.cover);
		files.set(tree.info.coverFileName, cover);
	}
	return files;
}

function levelOf(tree: LevelTree, former: Level, formerCover: string): SharedLevel {
	const shows = entriesById(tree.shows);
	const difficulties = tree.difficulties.map((difficulty) =>
		levelDifficulty(difficulty, shows.get(difficulty.showId) as ElementShow | undefined)
	);
	const files = filesOf(tree, former, formerCover);
	return keep({ info: tree.info, difficulties, files }, tree);
}

/** Without what somebody else has removed meanwhile, or moved so that it is no longer above. */
function settledShow(show: ElementShow): ElementShow {
	const above = new Set(show.elements.map(({ id }) => id));
	const groups = show.groups.map((group) => {
		const isAbove = (member: Member) => above.has(memberId(member));
		const members = group.members.filter(isAbove);
		above.add(group.id);
		if (members.length === group.members.length) {
			return group;
		}
		return { ...group, members };
	});
	if (groups.every((group, index) => group === show.groups[index])) {
		return show;
	}
	return { ...show, groups };
}

/** A show that one person has stopped using and removed while another one gave it to a difficulty. */
function lostShows(tree: LevelTree, before: LevelTree): ElementShow[] {
	const present = new Set(tree.shows.map(idOfEntry));
	const wanted = new Set(tree.difficulties.map(({ showId }) => showId));
	return before.shows.filter((show) => {
		const id = idOfEntry(show);
		return wanted.has(id) && !present.has(id);
	});
}

/** Two changes that fit on their own may not fit together. This makes the same of them on every side. */
function settled(tree: LevelTree, before: LevelTree): LevelTree {
	const old = new Set(before.shows);
	const kept = tree.shows.map((show) => {
		if (old.has(show)) {
			return show;
		}
		return settledShow(show);
	});
	const shows = [...kept, ...lostShows(tree, before)];
	const isSettled =
		shows.length === tree.shows.length && shows.every((show, index) => show === tree.shows[index]);
	if (isSettled) {
		return tree;
	}
	return { ...tree, shows: sortEntries(shows, false) as ElementShow[] };
}

/** Both of two people may have removed one of the last two difficulties, or added the same one. */
function assertDifficulties({ difficulties }: LevelTree): void {
	if (difficulties.length === 0) {
		throw new LevelError('A level needs a difficulty.');
	}
	const names = difficulties.map(({ characteristic, name }) => `${characteristic}/${name}`);
	if (new Set(names).size < names.length) {
		throw new LevelError('Somebody else has just added this difficulty.');
	}
}

function applyPaths(before: SharedLevel, operations: PathOperation[]): SharedLevel {
	const changed = withOperations(levelShape, before.tree, operations);
	const tree = settled(changed, before.tree);
	if (tree === before.tree) {
		return before;
	}
	assertDifficulties(tree);
	return levelOf(tree, before.level, before.tree.cover);
}

/** The tempo of every difficulty, by which a change of the grid can be taken back. */
export function sharedTempo({ level }: SharedLevel): Tempo {
	const { beatsPerMinute, events, others } = tempoOf(level);
	const eventsOf = [...others].map(([difficulty, own]) => [idOfEntry(difficulty), own] as const);
	return { beatsPerMinute, events, eventsOf: Object.fromEntries(eventsOf) };
}

/** Difficulties whose tempos differ cannot go on with one show. */
function retimedShows(
	before: LevelTree,
	difficulties: Difficulty[]
): Pick<LevelTree, 'shows' | 'difficulties'> {
	const shows = new Map<string, ElementShow>();
	const shared = before.difficulties.map(({ showId }, index) => {
		const old = entriesById(before.shows).get(showId) as ElementShow;
		const show = difficulties[index].elements || old;
		let id = showId;
		const taken = shows.get(id);
		if (taken !== undefined && taken !== show) {
			id = `${showId}+${idOfEntry(difficulties[index])}`.slice(-200);
		}
		shows.set(id, setMark(show, { id, order: 0 }));
		return treeDifficulty(difficulties[index], id);
	});
	return { shows: [...shows.values()], difficulties: shared };
}

function applyTempo(before: SharedLevel, { to }: TempoOperation): SharedLevel {
	const level = retimeTo(before.level, to.beatsPerMinute, (difficulty) => {
		return to.eventsOf[idOfEntry(difficulty)] || to.events;
	});
	const changed = retimedShows(before.tree, level.difficulties);
	const tree = { ...before.tree, info: level.info, ...changed };
	sortAll(levelShape, tree);
	return keep(level, tree);
}

/** The same operations lead to the same level on every side. Throws LevelError if they make no sense. */
export function applyOperations(
	before: SharedLevel,
	operations: readonly Operation[]
): SharedLevel {
	let result = before;
	let waiting: PathOperation[] = [];
	for (const operation of operations) {
		if (operation.kind !== 'tempo') {
			waiting.push(operation);
			continue;
		}
		result = applyTempo(applyPaths(result, waiting), operation);
		waiting = [];
	}
	return applyPaths(result, waiting);
}

export function packLevel({ tree }: SharedLevel): unknown {
	return packed(levelShape, tree);
}

/** `song` is that of the level, which is not packed. */
export function unpackLevel(content: unknown, song?: Uint8Array): SharedLevel {
	const tree = unpacked(levelShape, withEarlierPackedTurns(content)) as LevelTree;
	const files = new Map<string, Uint8Array>();
	if (song !== undefined) {
		files.set(tree.info.songFileName, song);
	}
	const empty: Level = { info: { ...tree.info, coverFileName: '' }, difficulties: [], files };
	return levelOf(tree, empty, '');
}

/** What is there now at the place an operation is about. */
export function currentValue({ tree }: SharedLevel, path: string[]): unknown {
	return valueAt(tree, path);
}

export function orderAt(shared: SharedLevel, path: string[]): number | undefined {
	const entry = currentValue(shared, path) as Entry | undefined;
	return entry && markOf(entry)?.order;
}
