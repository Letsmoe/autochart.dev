/** When a version is kept by itself, and which old ones go. */
import { listNames, listOf } from '#lib/editor/operations.ts';
import type { Difficulty, Level } from '#lib/level/index.ts';
import { versionLimits, type VersionReason, type VersionSummary } from '#lib/shared/versions.ts';
import { keyOf } from '#lib/preview/levelChoice.ts';

const minute = 60_000;
/** After so long without a change, the next one begins a new session. */
const idleMilliseconds = 30 * minute;
/** While one goes on working. */
const workingMilliseconds = 30 * minute;
/** Between two large changes, as the steps of one drag. */
const largeChangeMilliseconds = minute / 3;
/** From so many objects added or removed on, a change is large. */
const largeChangeObjects = 40;

export interface Moments {
	/** Of the last version that was kept by itself. */
	lastKeptAt: number | undefined;
	lastChangeAt: number | undefined;
}

/** Whether the state before a change is to be kept, and why. */
export function dueReason(
	{ lastKeptAt, lastChangeAt }: Moments,
	now: number,
	isLarge: boolean
): VersionReason | undefined {
	if (lastKeptAt === undefined) {
		return 'session';
	}
	if (lastChangeAt !== undefined && now - lastChangeAt >= idleMilliseconds) {
		return 'session';
	}
	if (isLarge && now - lastKeptAt >= largeChangeMilliseconds) {
		return 'change';
	}
	if (now - lastKeptAt >= workingMilliseconds) {
		return 'session';
	}
	return undefined;
}

function differingObjects(before: Difficulty, after: Difficulty): number {
	return listNames.reduce((total, name) => {
		const old = listOf(before.beatmap, name);
		const next = listOf(after.beatmap, name);
		if (old === next) {
			return total;
		}
		const known = new Set(old);
		const added = next.filter((item) => !known.has(item)).length;
		const removed = old.length - (next.length - added);
		return total + Math.max(added, removed);
	}, 0);
}

export function isLargeChange(before: Level, after: Level): boolean {
	if (before.difficulties.length !== after.difficulties.length) {
		return true;
	}
	const known = new Map(before.difficulties.map((difficulty) => [keyOf(difficulty), difficulty]));
	let count = 0;
	for (const difficulty of after.difficulties) {
		const old = known.get(keyOf(difficulty));
		if (old === undefined) {
			return true;
		}
		count += differingObjects(old, difficulty);
	}
	return count >= largeChangeObjects;
}

type Weighed = Pick<VersionSummary, 'id' | 'reason' | 'createdAt' | 'contentBytes'>;

function dayOf(milliseconds: number): number {
	return Math.floor(milliseconds / (24 * 60 * minute));
}

/** Of the automatic versions, newest first: the newest ones and one of every earlier day. */
function spread(automatic: Weighed[]): Weighed[] {
	const days = new Set<number>();
	return automatic.filter(({ createdAt }, index) => {
		const day = dayOf(createdAt);
		const isFirstOfDay = !days.has(day);
		days.add(day);
		return index < versionLimits.newestAutomatic || isFirstOfDay;
	});
}

function totalBytes(versions: Weighed[]): number {
	return versions.reduce((total, { contentBytes }) => total + contentBytes, 0);
}

/** The ids of the versions of a level that are no longer kept. Named ones always stay. */
export function thinnedOut(versions: Weighed[]): string[] {
	const newestFirst = [...versions].sort((first, second) => second.createdAt - first.createdAt);
	const named = newestFirst.filter(({ reason }) => reason === 'named');
	const automatic = spread(newestFirst.filter(({ reason }) => reason !== 'named')).slice(
		0,
		versionLimits.automaticPerLevel
	);
	let bytes = totalBytes(named) + totalBytes(automatic);
	while (bytes > versionLimits.bytesPerLevel && automatic.length > 0) {
		bytes -= (automatic.pop() as Weighed).contentBytes;
	}
	const staying = new Set([...named, ...automatic].map(({ id }) => id));
	return versions.filter(({ id }) => !staying.has(id)).map(({ id }) => id);
}
