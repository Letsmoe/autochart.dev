/** The colours a difficulty is shown in: the level's own where it has them, else the stage's. */
import {
	ownColorOf,
	type Color,
	type ColorScheme,
	type Difficulty,
	type LevelInfo,
	type LevelObject
} from '#lib/level/index.ts';
import { stageSchemes } from './stageSchemes';

/** All as CSS colours such as `#c81414`. */
export interface LevelColors {
	saberLeft: string;
	saberRight: string;
	environmentLeft: string;
	environmentRight: string;
	boostLeft: string;
	boostRight: string;
	obstacle: string;
	environmentWhite: string;
	boostWhite: string;
}

type ColorName = keyof LevelColors;

/** [ours, in a colour scheme, in SongCore's custom data], in the order of the stage schemes. */
const sources: [ColorName, keyof ColorScheme, string][] = [
	['saberLeft', 'saberAColor', '_colorLeft'],
	['saberRight', 'saberBColor', '_colorRight'],
	['environmentLeft', 'environmentColor0', '_envColorLeft'],
	['environmentRight', 'environmentColor1', '_envColorRight'],
	['boostLeft', 'environmentColor0Boost', '_envColorLeftBoost'],
	['boostRight', 'environmentColor1Boost', '_envColorRightBoost'],
	['obstacle', 'obstaclesColor', '_obstacleColor'],
	['environmentWhite', 'environmentColorW', '_envColorWhite'],
	['boostWhite', 'environmentColorWBoost', '_envColorWhiteBoost']
];

function isColor(value: unknown): value is Color {
	return (
		typeof value === 'object' && value !== null && 'r' in value && 'g' in value && 'b' in value
	);
}

export function cssColor(color: { r: number; g: number; b: number }): string {
	const hex = [color.r, color.g, color.b].map((part) => {
		const byte = Math.round(Math.min(1, Math.max(0, Number(part))) * 255);
		return byte.toString(16).padStart(2, '0');
	});
	return `#${hex.join('')}`;
}

/** Of an object that has a colour of its own. */
export function ownCssColor(object: LevelObject): string | undefined {
	const color = ownColorOf(object);
	return color && cssColor(color);
}

export function stageColors(environmentName: string): LevelColors {
	let scheme = stageSchemes[environmentName];
	if (scheme === undefined) {
		scheme = stageSchemes.DefaultEnvironment;
	}
	const [saberLeft, saberRight, environmentLeft, environmentRight, boostLeft, boostRight] = scheme;
	const obstacle = scheme[6];
	const white = scheme[7];
	return {
		saberLeft,
		saberRight,
		environmentLeft,
		environmentRight,
		boostLeft,
		boostRight,
		obstacle,
		environmentWhite: white,
		boostWhite: white
	};
}

function environmentOf(info: LevelInfo, difficulty: Difficulty): string {
	const listed = info.environmentNames[difficulty.environmentIndex];
	if (listed === undefined) {
		return info.environmentName;
	}
	return listed;
}

function customData(difficulty: Difficulty): Record<string, unknown> {
	const data = difficulty.unknown._customData;
	if (typeof data !== 'object' || data === null) {
		return {};
	}
	return data as Record<string, unknown>;
}

function applyScheme(colors: LevelColors, scheme: ColorScheme | undefined): void {
	if (scheme === undefined || !scheme.useOverride) {
		return;
	}
	for (const [name, schemeKey] of sources) {
		const color = scheme[schemeKey];
		if (isColor(color)) {
			colors[name] = cssColor(color);
		}
	}
}

/** The stage's colours, over them the level's colour scheme if it overrides, over that SongCore's custom data. */
export function levelColors(info: LevelInfo, difficulty: Difficulty): LevelColors {
	const colors = stageColors(environmentOf(info, difficulty));
	applyScheme(colors, info.colorSchemes[difficulty.colorSchemeIndex]);
	const custom = customData(difficulty);
	for (const [name, , customKey] of sources) {
		const color = custom[customKey];
		if (isColor(color)) {
			colors[name] = cssColor(color);
		}
	}
	return colors;
}
