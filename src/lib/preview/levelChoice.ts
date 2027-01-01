/** Picking a difficulty of a level and what the preview needs of it. */
import { saberOf } from '#lib/elements/levelData.ts';
import { showOf } from '#lib/elements/showFiles.ts';
import { difficultyNames, environmentOf, type Difficulty, type Level } from '#lib/level/index.ts';
import { levelColors } from './colors';
import type { PreviewContent } from './content';

export function keyOf(difficulty: Pick<Difficulty, 'characteristic' | 'name'>): string {
	return `${difficulty.characteristic}/${difficulty.name}`;
}

const turnNames: Record<string, string> = { '360Degree': '360°', '90Degree': '90°' };

export function labelOf(difficulty: Difficulty): string {
	const name = difficulty.name.replace('ExpertPlus', 'Expert+');
	if (difficulty.characteristic === 'Standard') {
		return name;
	}
	return `${name} ${turnNames[difficulty.characteristic] || `(${difficulty.characteristic})`}`;
}

/** Standard before other characteristics, easier before harder. */
export function inOrder(difficulties: Difficulty[]): Difficulty[] {
	const rank = (difficulty: Difficulty) => {
		const standard = Number(difficulty.characteristic !== 'Standard');
		return standard * difficultyNames.length + difficultyNames.indexOf(difficulty.name);
	};
	return [...difficulties].sort((first, second) => rank(first) - rank(second));
}

/** The difficulty of the wanted name, else the hardest of Standard. */
export function chosenDifficulty(level: Level, wanted: string | undefined): Difficulty {
	const sorted = inOrder(level.difficulties);
	const named = sorted.find(
		(difficulty) => difficulty.name === wanted || keyOf(difficulty) === wanted
	);
	if (named !== undefined) {
		return named;
	}
	const standard = sorted.filter((difficulty) => difficulty.characteristic === 'Standard');
	if (standard.length > 0) {
		return standard[standard.length - 1];
	}
	return sorted[sorted.length - 1];
}

export function previewContent(level: Level, difficulty: Difficulty): PreviewContent {
	return {
		beatmap: difficulty.beatmap,
		beatsPerMinute: level.info.beatsPerMinute,
		noteJumpSpeed: difficulty.noteJumpSpeed,
		noteJumpOffset: difficulty.noteJumpOffset,
		environmentName: environmentOf(level.info, difficulty),
		colors: levelColors(level.info, difficulty),
		show: showOf(difficulty),
		saber: saberOf(level)
	};
}

export function songOf(level: Level): Uint8Array | undefined {
	const wanted = level.info.songFileName.toLowerCase();
	const found = [...level.files].find(([name]) => name.toLowerCase() === wanted);
	return found?.[1];
}

export function timeText(seconds: number): string {
	const whole = Math.max(0, Math.floor(seconds));
	return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
