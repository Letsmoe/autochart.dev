/** The tour about what comes after mapping: checking, more difficulties, versions and other people. */
import type { TourStep } from './steps';

const notes = { tab: 'edit', mode: 'notes' } as const;

export const finishSteps: TourStep[] = [
	{
		id: 'finish-hints',
		title: 'What the pictures tell you',
		targets: ['panels', 'timeline', 'view'],
		isBesideFirst: true,
		text: [
			'Each hint shows the notes it is about. “Cannot be played” comes first, so fix those. “Hard to play” is up to you, and “Only for ranked levels” doesn’t matter unless you want your level ranked. A click goes there and selects the notes.'
		],
		prepare: { tab: 'hints', mode: 'notes' }
	},
	{
		id: 'finish-speed',
		title: 'How fast the notes fly',
		targets: ['panels', 'view'],
		isBesideFirst: true,
		text: [
			'Every difficulty has its own note jump speed. Many notes need a higher one, so they don’t stand too close together. A higher “Jump offset” lets them appear earlier and gives more time to read.'
		],
		prepare: { tab: 'difficulty' }
	},
	{
		id: 'finish-difficulties',
		title: 'Something for everybody',
		targets: ['add-difficulties', 'panels'],
		isBesideFirst: true,
		text: [
			'Add an easier and a harder one. You can let them be generated from the song, start empty, or begin with a copy of what you have. Your other difficulties stay as they are.'
		],
		prepare: { tab: 'difficulty' }
	},
	{
		id: 'finish-again',
		title: 'Not happy with a part?',
		targets: ['generate-again', 'timeline'],
		isBesideFirst: true,
		text: [
			'“Generate again” writes the notes, the lights or both anew, for the whole song or only for the span you marked. “Notes” sets how many there should be. Undo ',
			{ action: 'undo' },
			' brings back what was there.'
		],
		prepare: { tab: 'difficulty' }
	},
	{
		id: 'finish-versions',
		title: 'Keep a version',
		targets: ['panels', 'timeline'],
		isBesideFirst: true,
		text: [
			'Before you try something big, give the level a name here and press “Keep”. “Compare” shows in the timeline what has changed since then, and you can go back to it.'
		],
		prepare: { tab: 'versions' }
	},
	{
		id: 'finish-people',
		title: 'Map with friends',
		targets: ['people'],
		text: [
			'“Edit together” makes a link, and whoever has it works on the same level at the same time. You can also let others only watch. They leave comments at a moment of the song, which you find in a panel of their own.'
		],
		prepare: notes
	},
	{
		id: 'finish-headset',
		title: 'Play it yourself',
		targets: ['headset', 'download'],
		text: [
			'Nothing tells you more than playing it. Link your headset once and your level gets there by itself, or download the zip ',
			{ action: 'download' },
			'. What felt wrong while playing is worth changing, even if there is no hint for it.'
		],
		prepare: notes
	},
	{
		id: 'finish-publish',
		title: 'Show it to everyone',
		targets: ['publish'],
		text: [
			'“Publish” puts the level on this site. When people have played it, “Hints” also shows you where they miss, so you can make it even better.'
		],
		prepare: notes
	}
];
