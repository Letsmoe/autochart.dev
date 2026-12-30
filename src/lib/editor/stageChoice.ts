/** Choosing the stage and the colours of a level, for all its difficulties. */
import type { Color, ColorScheme, Difficulty, Level } from '#lib/level/index.ts';
import type { LevelColors } from '#lib/preview/colors.ts';
import { coverColors } from './coverColors';
import { withCover } from './media';

/** Names in a colour scheme by the names the preview uses. */
export const schemeNames = {
	saberLeft: 'saberAColor',
	saberRight: 'saberBColor',
	environmentLeft: 'environmentColor0',
	environmentRight: 'environmentColor1',
	boostLeft: 'environmentColor0Boost',
	boostRight: 'environmentColor1Boost',
	obstacle: 'obstaclesColor'
} as const;

export type ColorName = keyof typeof schemeNames;

const customColorKeys = [
	'_colorLeft',
	'_colorRight',
	'_envColorLeft',
	'_envColorRight',
	'_envColorLeftBoost',
	'_envColorRightBoost',
	'_obstacleColor'
];

export function withStage(level: Level, environmentName: string): Level {
	const info = { ...level.info, environmentName, environmentNames: [environmentName] };
	const difficulties = level.difficulties.map((difficulty) => ({
		...difficulty,
		environmentIndex: 0
	}));
	return { ...level, info, difficulties };
}

/** Colours of other tools would win over the chosen ones. */
function withoutCustomColors(difficulty: Difficulty): Difficulty {
	const data = difficulty.unknown._customData;
	if (typeof data !== 'object' || data === null) {
		return { ...difficulty, colorSchemeIndex: 0 };
	}
	const kept = Object.fromEntries(
		Object.entries(data).filter(([key]) => !customColorKeys.includes(key))
	);
	const unknown = { ...difficulty.unknown, _customData: kept };
	return { ...difficulty, colorSchemeIndex: 0, unknown };
}

function withScheme(level: Level, schemes: ColorScheme[]): Level {
	return {
		...level,
		info: { ...level.info, colorSchemes: schemes },
		difficulties: level.difficulties.map(withoutCustomColors)
	};
}

export function colorOfHex(hex: string): Color {
	const [r, g, b] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
	return { r, g, b, a: 1 };
}

/** The colours as they are now, with the changed ones, as the level's own scheme. */
export function withColors(
	level: Level,
	current: LevelColors,
	changes: Partial<Record<ColorName, Color>>
): Level {
	const scheme: ColorScheme = { useOverride: true, name: 'AutoChart' };
	for (const [name, schemeName] of Object.entries(schemeNames)) {
		const key = name as ColorName;
		scheme[schemeName] = changes[key] || colorOfHex(current[key]);
	}
	return withScheme(level, [scheme]);
}

/** The stage's usual colours again. */
export function withoutColors(level: Level): Level {
	return withScheme(level, []);
}

/** The cover's colours for the notes, the sabers and the lights; the walls keep theirs. */
export async function withCoverColors(level: Level, current: LevelColors): Promise<Level> {
	const cover = level.files.get(level.info.coverFileName);
	if (cover === undefined) {
		throw new Error('The level has no cover.');
	}
	return withColors(level, current, { ...(await coverColors(cover)) });
}

/** The level with this picture as its cover and in its colours. */
export async function withCoverAndColors(
	level: Level,
	picture: File,
	current: LevelColors
): Promise<Level> {
	return withCoverColors(await withCover(level, picture), current);
}
