/** A pattern as the 3D view plays it, without a level: at a steady tempo on the first stage. */
import { emptyShow } from '#lib/elements/model.ts';
import { emptyBeatmap } from '#lib/level/index.ts';
import { stageColors } from '#lib/preview/colors.ts';
import type { PreviewContent } from '#lib/preview/content.ts';
import type { PatternContent } from '#lib/shared/patterns.ts';
import { insertPattern } from './clipping';
import { beatsOf } from './previewShapes';

const beatsPerMinute = 120;
const environmentName = 'DefaultEnvironment';
/** Time to see the first notes come, and to swing out after the last. */
const beatsBefore = 3;
const beatsAfter = 1;

export interface PatternDemo {
	content: PreviewContent;
	durationSeconds: number;
}

export function demoOf(pattern: PatternContent): PatternDemo {
	const { beatmap } = insertPattern(emptyBeatmap(), beatsPerMinute, pattern, beatsBefore);
	const beats = beatsBefore + beatsOf(pattern) + beatsAfter;
	return {
		content: {
			beatmap,
			beatsPerMinute,
			noteJumpSpeed: 14,
			noteJumpOffset: 0,
			environmentName,
			colors: stageColors(environmentName),
			show: emptyShow,
			saber: undefined
		},
		durationSeconds: (beats * 60) / beatsPerMinute
	};
}
