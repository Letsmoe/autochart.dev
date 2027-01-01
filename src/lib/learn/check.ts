/** Checks a level against a lesson's rules and the editor's own playability hints. */
import { severityOf, type HintRule } from '#lib/editor/hints/hint.ts';
import { playabilityHints } from '#lib/editor/playability.ts';
import { TempoMap, type Beatmap } from '#lib/level/index.ts';
import type { Lesson } from './lessons/lesson.ts';
import type { Finding, Work } from './rules/finding.ts';
import { songs } from './songs.ts';

/** The rules of the lessons say these better, for the learner and with their own idea of a break. */
const coveredRules: HintRule[] = ['sameSwing', 'behindWall', 'noRoom', 'handClap'];

/** In the order of time, what concerns the whole section last. */
function beatOf(finding: Finding): number {
	if (finding.beat === undefined) {
		return Infinity;
	}
	return finding.beat;
}

export function checkLesson(lesson: Lesson, beatmap: Beatmap): Finding[] {
	const song = songs[lesson.song];
	const work: Work = { beatmap, song, tempo: new TempoMap(song.beatsPerMinute, []) };
	const hints = playabilityHints(beatmap, work.tempo).filter(
		(hint) => severityOf(hint) === 'problem' && !coveredRules.includes(hint.rule)
	);
	const found = [...lesson.rules.flatMap((rule) => rule(work)), ...hints];
	const unique = new Map(found.map((finding) => [`${finding.beat}/${finding.message}`, finding]));
	return [...unique.values()].sort((first, second) => beatOf(first) - beatOf(second));
}
