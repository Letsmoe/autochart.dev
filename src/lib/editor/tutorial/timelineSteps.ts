/** The tour about the timeline: the grid, the ways through the song and the speed of the notes. */
import type { TourStep } from './steps';
import {
	changedGrid,
	changedSpeed,
	markedSpan,
	movedWhilePaused,
	startedRepeating
} from './watches';

const notes = { tab: 'edit', mode: 'notes' } as const;

export const timelineSteps: TourStep[] = [
	{
		id: 'timeline-grid',
		title: 'The grid',
		targets: ['grid', 'timeline'],
		text: [
			'Notes snap to these lines. ',
			{ action: 'finerGrid' },
			' makes the grid finer and ',
			{ action: 'coarserGrid' },
			' coarser. Use 1/3 or 1/6 for songs that swing in threes. Choose another one now.'
		],
		prepare: notes,
		watch: changedGrid
	},
	{
		id: 'timeline-tempo',
		title: 'Do the lines meet the beat?',
		targets: ['panels', 'timeline'],
		isBesideFirst: true,
		text: [
			'The thick lines should sit on the drums of the wave. If they don’t, correct “Tempo” and “First beat” here before you map anything. Everything you place afterwards depends on them.'
		],
		prepare: { tab: 'song', mode: 'notes' }
	},
	{
		id: 'timeline-look',
		title: 'Look and listen closely',
		targets: ['timeline'],
		text: [
			'Hold Ctrl and turn the mouse wheel to zoom. The spectrogram shows high and low sounds as colours, so you can see a hi-hat or a voice that the wave hides. And with “Speed” at 0.5× you hear what goes by too fast.'
		],
		prepare: notes
	},
	{
		id: 'timeline-go',
		title: 'Jump to a beat',
		targets: ['playback', 'timeline'],
		text: [
			'Press ',
			{ action: 'toBeat' },
			' and type a number to go to that beat. You can also click the ruler, or drag it to slide the song along. ',
			{ action: 'toStart' },
			' brings you back to the start.'
		],
		prepare: notes,
		watch: movedWhilePaused
	},
	{
		id: 'timeline-span',
		title: 'Mark a part',
		targets: ['timeline'],
		text: [
			'Hold Shift and drag over the ruler. A marked span is where light effects go, what “Generate again” can work on, and what you can play again and again.'
		],
		prepare: { ...notes, clearSelection: true },
		watch: markedSpan
	},
	{
		id: 'timeline-repeat',
		title: 'Play it again and again',
		targets: ['timeline', 'playback'],
		text: [
			'Press ',
			{ action: 'loop' },
			' to repeat the marked span until it feels right. Without a span, it repeats the next eight beats. The same key stops it, and ',
			{ action: 'clearSelection' },
			' clears the span.'
		],
		prepare: notes,
		watch: startedRepeating
	},
	{
		id: 'timeline-speed',
		title: 'Faster notes for the big moment',
		targets: ['timeline'],
		text: [
			'Right-click a beat and choose “Change the jump speed here”. From there on the notes fly faster, and a row for these changes appears. Set how much under “Values”; less than 0 makes them slower. Players need Beat Saber 1.40 or newer for it.'
		],
		prepare: { ...notes, clearSelection: true },
		watch: changedSpeed,
		lingerMilliseconds: 6000
	},
	{
		id: 'timeline-sections',
		title: 'Name the parts of the song',
		targets: ['panels', 'timeline'],
		isBesideFirst: true,
		text: [
			'“Sections” at the bottom of this panel names the verse, the chorus and so on. “Find from the sound” suggests them, and “Mark” turns one into a span. The cover, the song’s name and where its preview starts are here too.'
		],
		prepare: { tab: 'song', mode: 'notes' }
	}
];
