/** What a moderator can send to a player or mapper with a decision, written beforehand. */
import type { PlayFlag } from './playFlags';
import type { VerificationKind } from './rankingRules';

export const messageLength = 1000;

export const reviewChoices = ['confirmed', 'rejected', 'postponed', 'message', 'undo'] as const;
export type ReviewChoice = (typeof reviewChoices)[number];

export interface MessageTemplate {
	label: string;
	/** `{title}` stands for the level, `{findings}` for what the checks found, if that is anything. */
	text: string;
	/** The reason for the log. */
	note: string;
	/** Fits a play in which the checks found one of these. */
	flags?: PlayFlag[];
}

/** For players: what stood out, but not how much would have been fine. */
const findings: Record<PlayFlag, string> = {
	oddCuts: 'some cuts do not fit how your sabers moved',
	exactTiming: 'the notes are hit more evenly than people can',
	exactCuts: 'nearly every cut goes right through the middle',
	perfectSwings: 'nearly every swing is a full one',
	fastSabers: 'the sabers move faster than an arm can',
	smoothMovement: 'the sabers move more smoothly than a hand',
	wildMovement: 'the sabers jump around',
	stillHead: 'your head does not move at all',
	resemblesOther: 'the movement is nearly the same as in another play'
};

/** Signs of a play that was made up, and those of lost tracking. */
const madeUpFlags: PlayFlag[] = [
	'exactTiming',
	'exactCuts',
	'perfectSwings',
	'smoothMovement',
	'fastSabers',
	'stillHead'
];
const trackingFlags: PlayFlag[] = ['wildMovement', 'oddCuts'];

const playTemplates: Record<ReviewChoice, MessageTemplate[]> = {
	confirmed: [
		{
			label: 'Confirmed',
			text: 'Your play on {title} has been checked and counts now. Well played!',
			note: 'Looks like a real play'
		},
		{
			label: 'Impressive',
			text: 'We watched your play on {title}, and it is impressive. It has been checked and counts now.',
			note: 'Watched it, a very good player'
		}
	],
	rejected: [
		{
			label: 'Not a person',
			text: 'We took your play on {title} off the leaderboard, because the movement in its recording does not look like a person playing.{findings} Your other plays stay. If we got this wrong, write to us at the address in the imprint and we will look at it again.',
			note: 'The movement does not look like a person',
			flags: madeUpFlags
		},
		{
			label: 'Tracking trouble',
			text: 'We took your play on {title} off the leaderboard, because the controllers lost their tracking and the score cannot be checked.{findings} You did nothing wrong. Play it again and it will count.',
			note: 'Lost tracking',
			flags: trackingFlags
		},
		{
			label: 'Copied',
			text: 'We took your play on {title} off the leaderboard, because its movement is the same as in another play. Only plays you did yourself count. If we got this wrong, write to us at the address in the imprint and we will look at it again.',
			note: 'Same movement as another play',
			flags: ['resemblesOther']
		}
	],
	postponed: [
		{
			label: 'Takes longer',
			text: 'We are still looking at your play on {title}. It stays on the leaderboard and starts to count once it has been checked.',
			note: 'Needs a second look'
		}
	],
	message: [
		{
			label: 'Welcome',
			text: 'Welcome to the leaderboards! We saw your play on {title}. Have fun, and good luck with the next one.',
			note: 'Welcome'
		},
		{
			label: 'Check your setup',
			text: 'In your play on {title} the tracking looks unsteady. More light in the room and fresh batteries in the controllers often help.',
			note: 'Unsteady tracking'
		}
	],
	undo: [
		{
			label: 'Looking again',
			text: 'We are looking at your play on {title} once more. We will tell you when that is done.',
			note: 'Looking at it again'
		}
	]
};

const chartTemplates: Record<ReviewChoice, MessageTemplate[]> = {
	confirmed: [
		{
			label: 'Approved',
			text: 'Your level {title} has been checked and gives groove now. Thanks for making it!',
			note: 'Fair to rank'
		}
	],
	rejected: [
		{
			label: 'Too easy for its stars',
			text: 'Your level {title} stays playable but gives no groove, because it is much easier than its stars say.',
			note: 'Too easy for its stars'
		},
		{
			label: 'Not playable enough',
			text: 'Your level {title} stays on the site but gives no groove, because some of its notes cannot be hit in a fair way. Publish a changed version and it can count again.',
			note: 'Some notes cannot be hit'
		},
		{
			label: 'Made for points',
			text: 'Your level {title} stays on the site but gives no groove, because it seems to be made for collecting points rather than for playing.',
			note: 'Made for points'
		}
	],
	postponed: [
		{
			label: 'Takes longer',
			text: 'We are still looking at your level {title}. It gives groove once it has been checked.',
			note: 'Needs a second look'
		}
	],
	message: [
		{
			label: 'Nice level',
			text: 'We played your level {title} and liked it a lot. Keep them coming!',
			note: 'Praise'
		},
		{
			label: 'Something to fix',
			text: 'We looked at your level {title} and found a spot that is hard to play: ',
			note: 'Something to fix'
		}
	],
	undo: [
		{
			label: 'Looking again',
			text: 'We are looking at your level {title} once more. We will tell you when that is done.',
			note: 'Looking at it again'
		}
	]
};

/** Only what belongs to the message: a still head says nothing about lost tracking. */
function findingsText(template: MessageTemplate, flags: PlayFlag[]): string {
	const told = flags.filter((flag) => template.flags?.includes(flag));
	if (told.length === 0) return '';
	const list = new Intl.ListFormat('en').format(told.map((flag) => findings[flag]));
	return ` What stood out: ${list}.`;
}

/** The ready-made messages; the first is the one that fits what the checks found best. */
export function templatesFor(
	kind: VerificationKind,
	choice: ReviewChoice,
	title: string,
	flags: PlayFlag[] = []
): MessageTemplate[] {
	let templates = playTemplates;
	if (kind === 'chart') templates = chartTemplates;
	const fitting = (template: MessageTemplate) =>
		flags.filter((flag) => template.flags?.includes(flag)).length;
	return templates[choice]
		.toSorted((first, second) => fitting(second) - fitting(first))
		.map((template) => ({
			...template,
			text: template.text
				.replace('{title}', () => `“${title}”`)
				.replace('{findings}', () => findingsText(template, flags))
		}));
}
