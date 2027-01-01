/** What the editor points out about a level. Many rules and limits follow ChroMapper-AutoModder, see `licenses`. */
import type { Beatmap } from '#lib/level/index.ts';

/** Problems cannot be played as they are, warnings are hard to play, and the rest only keeps levels from being ranked. */
export type Severity = 'problem' | 'warning' | 'ranking';

interface RuleText {
	severity: Severity;
	title: string;
	advice: string;
}

/** In the order in which they are listed. */
export const hintRules = {
	oneSwing: {
		severity: 'problem',
		title: 'One swing cannot hit both',
		advice: 'Notes of one hand at the same moment are cut in one swing. Line them up along the cut.'
	},
	sameSwing: {
		severity: 'problem',
		title: 'Same swing twice',
		advice: 'The hand has no time to draw back. Turn a note around or leave more time.'
	},
	tooFast: {
		severity: 'problem',
		title: 'Too fast for one hand',
		advice: 'Move the notes apart, or line them up for one swing.'
	},
	handClap: {
		severity: 'problem',
		title: 'Hands hit each other',
		advice: 'Both hands swing towards each other. Move the notes apart or turn one.'
	},
	blockedPath: {
		severity: 'problem',
		title: 'Other hand’s note in the way',
		advice: 'The saber meets a note of the other colour first. Move one or turn the cut.'
	},
	sharedPlace: {
		severity: 'problem',
		title: 'Inside each other',
		advice: 'Move one of them to another place or give them more time.'
	},
	inWall: {
		severity: 'problem',
		title: 'Inside a wall',
		advice: 'Move the note or the wall.'
	},
	behindWall: {
		severity: 'problem',
		title: 'Behind a wall',
		advice: 'The wall stands between the player and the note. Move one of them.'
	},
	noRoom: {
		severity: 'problem',
		title: 'Nowhere to stand',
		advice: 'Walls block both middle columns. Leave one of them free.'
	},
	hidden: {
		severity: 'problem',
		title: 'Hidden',
		advice: 'What is in front of the eyes covers it. Leave more time or move one aside.'
	},
	chainHead: {
		severity: 'problem',
		title: 'Broken chain',
		advice: 'A chain needs a note at its start, at least one link, and its end after its start.'
	},
	afterSong: {
		severity: 'problem',
		title: 'After the song',
		advice: 'The song is over by then. Delete what comes later.'
	},
	early: {
		severity: 'warning',
		title: 'Starts too early',
		advice: 'Give players 1.5 seconds to get ready.'
	},
	bombInSwing: {
		severity: 'warning',
		title: 'Bomb in the swing',
		advice: 'The saber comes through there right before or after the cut. Move the bomb aside.'
	},
	closeBehind: {
		severity: 'warning',
		title: 'Close behind the other hand’s note',
		advice: 'Cutting one easily hits the other too. Move one aside or leave more time.'
	},
	dodging: {
		severity: 'warning',
		title: 'Many dodges',
		advice: 'The head has to change sides three times in a second. Leave out some walls.'
	},
	chainRushed: {
		severity: 'warning',
		title: 'No time after a chain',
		advice: 'Leave at least as much time after a chain as the chain takes.'
	},
	chainBend: {
		severity: 'warning',
		title: 'Chain bends too far',
		advice: 'Let the chain go on within 45° of the cut of its first note.'
	},
	chainGaps: {
		severity: 'warning',
		title: 'Gaps in a chain',
		advice: 'Use more links or a shorter chain.'
	},
	lateEnd: {
		severity: 'ranking',
		title: 'Ends too late',
		advice: 'Ranked levels leave 2 seconds after the last note.'
	},
	short: {
		severity: 'ranking',
		title: 'Short level',
		advice: 'Ranked levels have 45 seconds from the first to the last note.'
	},
	earlyChain: {
		severity: 'ranking',
		title: 'Early chain',
		advice: 'Ranked levels have no chains among their first 16 notes.'
	},
	fewLights: {
		severity: 'ranking',
		title: 'Few lights',
		advice: 'Ranked levels have one light event per beat on average.'
	}
} as const satisfies Record<string, RuleText>;

export type HintRule = keyof typeof hintRules;

/** What a hint is about. */
export type HintObjects = Partial<Pick<Beatmap, 'notes' | 'bombs' | 'walls' | 'chains'>>;

export interface Hint {
	rule: HintRule;
	beat: number;
	message: string;
	/** Nothing for what concerns the whole level. */
	objects: HintObjects;
}

export function severityOf({ rule }: Hint): Severity {
	return hintRules[rule].severity;
}
