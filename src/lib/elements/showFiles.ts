/**
 * The light shows of a level as files: next to the beatmap `X.dat` lies `X.elements.dat`. Difficulties with the
 * same show have the same object in memory; in the level's folder, one of them has the file and the others name it.
 */
import { LevelError } from '#lib/level/errors.ts';
import type { JsonObject } from '#lib/level/json.ts';
import type { Difficulty, Level } from '#lib/level/model.ts';
import { elementsVersion, emptyShow, isEmptyShow, showLimits, type ElementShow } from './model';
import { parseShow, writtenShow } from './parse';

const showEnding = '.elements.dat';
const beatmapEnding = /\.dat$/i;

/** What shows are read from. File names count without regard to case. */
export interface ShowFolder {
	nameOf(name: string): string | undefined;
	/** In bytes. */
	sizeOf(name: string): number;
	json(name: string, mostBytes: number): JsonObject;
}

/** Of a beatmap file, as `sameAs` names it. */
function baseName(fileName: string): string {
	return fileName.replace(beatmapEnding, '');
}

export function showFileName(beatmapFileName: string): string {
	return baseName(beatmapFileName) + showEnding;
}

function isTheSameName(first: string, second: string): boolean {
	return first.toLowerCase() === second.toLowerCase();
}

class ShowReader {
	/** By the names of the files that hold a show, as they are in the folder. */
	private readonly shows = new Map<string, ElementShow>();
	private bytes = 0;

	constructor(
		private readonly folder: ShowFolder,
		private readonly beatmapFiles: string[]
	) {}

	/** Undefined for a difficulty without a show. */
	of(beatmapFile: string): ElementShow | undefined {
		const file = this.folder.nameOf(showFileName(beatmapFile));
		if (file === undefined) {
			return undefined;
		}
		const known = this.shows.get(file);
		if (known !== undefined) {
			return known;
		}
		const content = this.content(file);
		if (content.sameAs === undefined) {
			return this.keep(file, content);
		}
		return this.showNamedBy(content);
	}

	private keep(file: string, content: JsonObject): ElementShow {
		const show = parseShow(content);
		this.shows.set(file, show);
		return show;
	}

	private content(file: string): JsonObject {
		this.bytes += this.folder.sizeOf(file);
		if (this.bytes > showLimits.levelBytes) {
			throw new LevelError('The light shows of this level are too large.');
		}
		return this.folder.json(file, showLimits.bytes);
	}

	private showNamedBy({ version, sameAs }: JsonObject): ElementShow {
		const other = this.beatmapFiles.find(
			(name) => typeof sameAs === 'string' && isTheSameName(baseName(name), sameAs)
		);
		if (version !== elementsVersion || other === undefined) {
			throw new LevelError('A light show of this level names a difficulty that does not exist.');
		}
		const file = this.folder.nameOf(showFileName(other));
		if (file === undefined) {
			throw new LevelError('A light show of this level names a difficulty without one.');
		}
		const known = this.shows.get(file);
		if (known !== undefined) {
			return known;
		}
		const content = this.content(file);
		if (content.sameAs !== undefined) {
			throw new LevelError('A light show of this level names a difficulty without one of its own.');
		}
		return this.keep(file, content);
	}
}

/** Gives every difficulty its show, if it has one. Throws LevelError for one that is wrong. */
export function withShows<Owner extends { fileName: string }>(
	difficulties: Owner[],
	folder: ShowFolder
): (Owner & { elements?: ElementShow })[] {
	const files = difficulties.map(({ fileName }) => fileName);
	const reader = new ShowReader(folder, files);
	return difficulties.map((difficulty) => {
		const elements = reader.of(difficulty.fileName);
		if (elements === undefined || isEmptyShow(elements)) {
			return difficulty;
		}
		return { ...difficulty, elements };
	});
}

function checkSize(text: string): void {
	if (new TextEncoder().encode(text).length > showLimits.bytes) {
		throw new LevelError(
			`A light show is at most ${showLimits.bytes / 1_000_000} MB large. This one is larger.`
		);
	}
}

/** The files for all shows, by their names. The difficulties have the file names they are written with. */
export function writtenShows(difficulties: Difficulty[]): Map<string, string> {
	const files = new Map<string, string>();
	const owners = new Map<string, string>();
	const texts = new Map<ElementShow, string>();
	for (const { fileName, elements } of difficulties) {
		if (elements === undefined || isEmptyShow(elements)) {
			continue;
		}
		const text = texts.get(elements) || JSON.stringify(writtenShow(elements));
		texts.set(elements, text);
		const owner = owners.get(text);
		if (owner !== undefined) {
			const shared = { version: elementsVersion, sameAs: baseName(owner) };
			files.set(showFileName(fileName), JSON.stringify(shared));
			continue;
		}
		checkSize(text);
		owners.set(text, fileName);
		files.set(showFileName(fileName), text);
	}
	return files;
}

export function showOf({ elements }: Pick<Difficulty, 'elements'>): ElementShow {
	return elements || emptyShow;
}

export function sharesShow(first: Difficulty, second: Difficulty): boolean {
	return first.elements !== undefined && first.elements === second.elements;
}

function withOwnShow(difficulty: Difficulty, show: ElementShow | undefined): Difficulty {
	const next = { ...difficulty };
	delete next.elements;
	if (show !== undefined && !isEmptyShow(show)) {
		next.elements = show;
	}
	return next;
}

/** The level with another show for the given difficulties. All others keep theirs. */
export function withShow(
	level: Level,
	targets: readonly Difficulty[],
	show: ElementShow | undefined
): Level {
	const difficulties = level.difficulties.map((difficulty) => {
		if (!targets.includes(difficulty)) {
			return difficulty;
		}
		return withOwnShow(difficulty, show);
	});
	return { ...level, difficulties };
}
