/** What the preview shows. */
import type { SaberChoice } from '#lib/elements/levelData.ts';
import type { ElementShow } from '#lib/elements/model.ts';
import type { Beatmap } from '#lib/level/index.ts';
import type { LevelColors } from './colors';

export interface PreviewContent {
	beatmap: Beatmap;
	beatsPerMinute: number;
	/** Metres per second. */
	noteJumpSpeed: number;
	/** In beats, added to the usual jump distance. */
	noteJumpOffset: number;
	environmentName: string;
	colors: LevelColors;
	/** The light elements of the difficulty. */
	show: ElementShow;
	/** What the mapper recommends to play the level with. */
	saber: SaberChoice | undefined;
}
