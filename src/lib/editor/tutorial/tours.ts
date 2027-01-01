/** All tours of the editor. */
import { copySteps } from './copySteps';
import { cueSteps } from './cueSteps';
import { basicShowStep, elementSteps } from './elementSteps';
import { extensionSteps } from './extensionSteps';
import { finishSteps } from './finishSteps';
import { lightSteps } from './lightSteps';
import { noteSteps } from './noteSteps';
import { patternSteps } from './patternSteps';
import { rotationSteps } from './rotationSteps';
import { selectionSteps } from './selectionSteps';
import { stageSteps } from './stageSteps';
import type { TourStep } from './steps';
import { timelineSteps } from './timelineSteps';
import { Tour, tutorialSeenKey } from './tour.svelte';
import { workspaceSteps } from './workspaceSteps';

export interface NamedTour {
	title: string;
	/** What it is about, for the list of tours. */
	summary: string;
	tour: Tour;
	steps: TourStep[];
}

export type TourName =
	| 'workspace'
	| 'notes'
	| 'selection'
	| 'timeline'
	| 'patterns'
	| 'lights'
	| 'stage'
	| 'elements'
	| 'copies'
	| 'cues'
	| 'rotation'
	| 'extensions'
	| 'finish';

type Description = Pick<NamedTour, 'title' | 'summary'>;

function namedTour(name: TourName, steps: TourStep[], description: Description): NamedTour {
	return { ...description, tour: new Tour(steps.length, `${tutorialSeenKey}-${name}`), steps };
}

/** In the order in which they are worth taking. */
export function createTours(offersBasicShows: boolean): Record<TourName, NamedTour> {
	const offeredElementSteps = elementSteps.filter(
		({ id }) => offersBasicShows || id !== basicShowStep
	);
	return {
		workspace: {
			title: 'First steps',
			summary: 'Once through the whole editor, from play to publish.',
			tour: new Tour(workspaceSteps.length),
			steps: workspaceSteps
		},
		notes: namedTour('notes', noteSteps, {
			title: 'Notes, bombs and walls',
			summary: 'Move and turn notes, and join them with arcs and chains.'
		}),
		selection: namedTour('selection', selectionSteps, {
			title: 'Many at once',
			summary: 'Select, mirror, copy, and set exact values together.'
		}),
		timeline: namedTour('timeline', timelineSteps, {
			title: 'The timeline',
			summary: 'Grid and tempo, repeating a part, and faster notes in mid-song.'
		}),
		patterns: namedTour('patterns', patternSteps, {
			title: 'Patterns',
			summary: 'Keep what feels good and use it again.'
		}),
		lights: namedTour('lights', lightSteps, {
			title: 'Lights',
			summary: 'Place, draw and repeat lights, and fill a part with an effect.'
		}),
		stage: namedTour('stage', stageSteps, {
			title: 'Stage and colours',
			summary: 'Choose the room and its colours, and keep them for later.'
		}),
		elements: namedTour('elements', offeredElementSteps, {
			title: 'Light elements',
			summary: 'Build your own shapes of light around the lane.'
		}),
		copies: namedTour('copies', copySteps, {
			title: 'Copies and motion',
			summary: 'Turn one element into a tunnel that spins.'
		}),
		cues: namedTour('cues', cueSteps, {
			title: 'Cues',
			summary: 'Let elements change with the song, and send a wave through them.'
		}),
		rotation: namedTour('rotation', rotationSteps, {
			title: '360° and 90° levels',
			summary: 'Let the notes come from all sides.'
		}),
		extensions: namedTour('extensions', extensionSteps, {
			title: 'Mapping Extensions',
			summary: 'Place beyond the 4 × 3 grid and build with walls.'
		}),
		finish: namedTour('finish', finishSteps, {
			title: 'Check, polish and share',
			summary: 'Hints, difficulties, versions, friends and publishing.'
		})
	};
}
