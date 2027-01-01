/** Which stage a difficulty has. Those that turn the player usually have one of their own. */
import { isRotating } from './laneRotations';
import type { Difficulty, Level, LevelInfo } from './model';

export const defaultRotatingEnvironment = 'GlassDesertEnvironment';

type Staged = Pick<Difficulty, 'characteristic' | 'environmentIndex'>;

export function environmentOf(
	info: Pick<LevelInfo, 'environmentName' | 'environmentNames'>,
	{ environmentIndex }: Pick<Difficulty, 'environmentIndex'>
): string {
	return info.environmentNames[environmentIndex] || info.environmentName;
}

function rotatingEnvironment({ allDirectionsEnvironmentName }: LevelInfo): string {
	return allDirectionsEnvironmentName || defaultRotatingEnvironment;
}

/** Older files name two stages for the whole level, and the game takes the one that fits the difficulty. */
export function withListedEnvironments<Entry extends Staged>(
	info: LevelInfo,
	entries: Entry[]
): { info: LevelInfo; entries: Entry[] } {
	if (info.environmentNames.length > 0 || !entries.some(isRotating)) {
		return { info, entries };
	}
	return {
		info: { ...info, environmentNames: [info.environmentName, rotatingEnvironment(info)] },
		entries: entries.map((entry) => ({ ...entry, environmentIndex: Number(isRotating(entry)) }))
	};
}

/** The level with the stage for a new difficulty of this kind in its list, and the place it has there. */
export function withEnvironmentFor(
	level: Level,
	characteristic: string
): { level: Level; environmentIndex: number } {
	const { info, difficulties } = level;
	const wantsRotating = isRotating({ characteristic });
	const similar = difficulties.find((other) => isRotating(other) === wantsRotating);
	if (similar !== undefined) {
		return { level, environmentIndex: similar.environmentIndex };
	}
	let name = info.environmentName;
	if (wantsRotating) {
		name = rotatingEnvironment(info);
	}
	let environmentNames = info.environmentNames;
	if (environmentNames.length === 0) {
		environmentNames = [info.environmentName];
	}
	if (!environmentNames.includes(name)) {
		environmentNames = [...environmentNames, name];
	}
	return {
		level: { ...level, info: { ...info, environmentNames } },
		environmentIndex: environmentNames.indexOf(name)
	};
}

/** One stage for the difficulties that turn the player and one for the others. */
export function withEnvironments(level: Level, usual: string, rotating: string): Level {
	const { info, difficulties } = level;
	let environmentNames = [usual];
	if (difficulties.some(isRotating)) {
		environmentNames = [usual, rotating];
	}
	return {
		...level,
		info: {
			...info,
			environmentName: usual,
			allDirectionsEnvironmentName: rotating,
			environmentNames
		},
		difficulties: difficulties.map((difficulty) => ({
			...difficulty,
			environmentIndex: Number(isRotating(difficulty))
		}))
	};
}
