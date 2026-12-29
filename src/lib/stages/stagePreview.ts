/** A saved stage as the 3D view shows it, without a level: in the stage's idle lights. */
import { emptyBeatmap } from '#lib/level/index.ts';
import { stageColors } from '#lib/preview/colors.ts';
import type { PreviewContent } from '#lib/preview/content.ts';
import type { StageContent } from './stageContent';

export function stagePreviewContent({
	environmentName,
	colors,
	show
}: StageContent): PreviewContent {
	return {
		beatmap: emptyBeatmap(),
		beatsPerMinute: 120,
		noteJumpSpeed: 16,
		noteJumpOffset: 0,
		environmentName,
		colors: { ...stageColors(environmentName), ...colors },
		show,
		saber: undefined
	};
}
