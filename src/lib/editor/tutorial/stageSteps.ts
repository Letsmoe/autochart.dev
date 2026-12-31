/** The tour about the stage, its colours, and saving it for other levels. */
import type { TourStep } from './steps';
import { changedColors, changedStage, hidStage } from './watches';

const stage = { tab: 'stage' } as const;

export const stageSteps: TourStep[] = [
	{
		id: 'stage-choose',
		title: 'The room around the notes',
		targets: ['panels', 'view'],
		isBesideFirst: true,
		text: [
			'The stage is the place your level is played in. Each one has its own lamps, so the same lights look different everywhere. Click another picture and see how the mood changes.'
		],
		prepare: stage,
		watch: changedStage,
		lingerMilliseconds: 4000
	},
	{
		id: 'stage-lights',
		title: 'When the lights don’t fit',
		targets: ['panels', 'view'],
		isBesideFirst: true,
		text: [
			'Sometimes the new stage has no lamps for the lights you already placed. The editor tells you when that happens, and “Carry them over” moves them to lamps that are there.'
		],
		prepare: stage
	},
	{
		id: 'stage-colors',
		title: 'Colours of your own',
		targets: ['panels', 'view'],
		isBesideFirst: true,
		text: [
			'Below the pictures are the colours of the sabers, the lights and the walls. Change one of them. Two colours that are easy to tell apart make a level much easier to read.'
		],
		prepare: stage,
		watch: changedColors,
		lingerMilliseconds: 6000
	},
	{
		id: 'stage-hide',
		title: 'Only what you built',
		targets: ['element-tools', 'view'],
		text: [
			'You don’t need the stage at all. “Hide the stage” takes it away from the cursor on, so only the platform and your own light elements are left. It can come back later in the song.'
		],
		prepare: { tab: 'elements' },
		watch: hidStage,
		lingerMilliseconds: 4000
	},
	{
		id: 'stage-save',
		title: 'Keep it for the next level',
		targets: ['panels'],
		text: [
			'“Save stage” further down keeps the stage, its colours and your light elements together. You can use it again in any level, or share it in the workshop. Under “Shared” you find what others made.'
		],
		prepare: stage
	}
];
