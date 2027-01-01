/** The tour about placing beyond the game's grid. */
import type { TourStep } from './steps';
import { placedSomething, turnedExtensionsOn } from './watches';

const placing = { tab: 'edit', mode: 'notes', placing: true } as const;

export const extensionSteps: TourStep[] = [
	{
		id: 'extension-on',
		title: 'More than 4 × 3',
		targets: ['extensions', 'view'],
		isBesideFirst: true,
		text: [
			'With Mapping Extensions you can put notes and walls anywhere, in any size. Players then need AutoChart or the mod of that name, so use it for levels that are really built around it. Turn it on here.'
		],
		prepare: placing,
		watch: turnedExtensionsOn
	},
	{
		id: 'extension-grid',
		title: 'Choose your grid',
		targets: ['extensions', 'view'],
		isBesideFirst: true,
		text: [
			'“Grid” has some to begin with. Or type how many columns and rows you want, how large a cell is, and how far to move it. A grid you like can be saved under its own name. It only helps you place things; the notes you have stay where they are.'
		],
		prepare: placing
	},
	{
		id: 'extension-place',
		title: 'Out of the usual places',
		targets: ['view', 'extensions'],
		isBesideFirst: true,
		text: [
			'Place something outside of the middle 4 × 3 squares. The timeline gets a row for each new column. Players can still only reach as far as their arms, so go far out with walls rather than with notes.'
		],
		prepare: placing,
		watch: placedSomething
	},
	{
		id: 'extension-walls',
		title: 'Build with walls',
		targets: ['view', 'tools'],
		isBesideFirst: true,
		text: [
			'Choose “Wall” ',
			{ action: 'toolWall' },
			' and drag from one corner to the other. Now a wall ends exactly where you let go, also at the top. For thin or tiny ones, set the width and the height under “Values”, for example 0.1.'
		],
		prepare: placing,
		watch: placedSomething
	},
	{
		id: 'extension-back',
		title: 'And back again',
		targets: ['extensions', 'timeline'],
		isBesideFirst: true,
		text: [
			'The panel counts what needs the mod. “Select them” shows you where it is, and “Fit to 4 × 3” moves everything into the usual grid. After that, everybody can play the level again.'
		],
		prepare: placing
	}
];
