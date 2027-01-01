/** The tour about cues that run through copies and come back later in the song. */
import type { TourStep } from './steps';
import { choseElement, delayedCue, movedWhilePaused, playedAndPaused, setCue } from './watches';

const elements = { tab: 'elements' } as const;

export const cueSteps: TourStep[] = [
	{
		id: 'cue-choose',
		title: 'A shape that does nothing yet',
		targets: ['view', 'panels'],
		text: [
			'An element with several copies looks nice, but it doesn’t know about the music. We will let a wave run through it. Click one to choose it. If yours has no copies yet, give it some under “Copies” first.'
		],
		prepare: elements,
		watch: choseElement
	},
	{
		id: 'cue-moment',
		title: 'Pick the moment',
		targets: ['timeline', 'view'],
		text: [
			'A cue is a change that happens at one moment of the song. Go to where a new bar begins, for example beat 8, with ',
			{ action: 'stepForward' },
			', or click the ruler of the timeline.'
		],
		prepare: elements,
		watch: movedWhilePaused,
		lingerMilliseconds: 4000
	},
	{
		id: 'cue-set',
		title: 'Say what changes',
		targets: ['view', 'element-bar'],
		text: [
			'Now change the element. Pull it up a little, or make it taller with “Scale”. Then press “Set a cue” ',
			{ action: 'elementCue' },
			'. Before this beat it stays as it was.'
		],
		prepare: elements,
		watch: setCue,
		lingerMilliseconds: 2500
	},
	{
		id: 'cue-wave',
		title: 'Let it travel',
		targets: ['timeline', 'view'],
		text: [
			'The block in the timeline is your cue. Click it, open “Timing” and pull “From copy to copy” to the right. The copies now follow each other instead of moving together, and that is your wave.'
		],
		prepare: elements,
		watch: delayedCue,
		lingerMilliseconds: 6000
	},
	{
		id: 'cue-repeat',
		title: 'Do it again',
		targets: ['timeline', 'view'],
		text: [
			'Songs repeat themselves, so your lights can too. “Repeat” is in the same bar as “Timing”. It copies the cue to later beats, for example four times, every four beats.'
		],
		prepare: elements,
		watch: setCue,
		lingerMilliseconds: 3000
	},
	{
		id: 'cue-play',
		title: 'Watch the wave',
		targets: ['view', 'playback'],
		text: [
			'Go to the start ',
			{ action: 'toStart' },
			' and press play ',
			{ action: 'play' },
			'. If the wave feels late, drag its block a bit to the left. Pause when you have seen it.'
		],
		prepare: elements,
		watch: playedAndPaused
	}
];
