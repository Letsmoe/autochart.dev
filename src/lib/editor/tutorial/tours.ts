/** All tours of the editor. */
import { copySteps } from './copySteps';
import { cueSteps } from './cueSteps';
import { basicShowStep, elementSteps } from './elementSteps';
import { lightSteps } from './lightSteps';
import { patternSteps } from './patternSteps';
import { stageSteps } from './stageSteps';
import { tourSteps, type TourStep } from './steps';
import { Tour, tutorialSeenKey } from './tour.svelte';

export interface NamedTour {
	tour: Tour;
	steps: TourStep[];
}

export type TourName =
	'workspace' | 'lights' | 'elements' | 'copies' | 'cues' | 'stage' | 'patterns';

function namedTour(name: TourName, steps: TourStep[]): NamedTour {
	return { tour: new Tour(steps.length, `${tutorialSeenKey}-${name}`), steps };
}

export function createTours(offersBasicShows: boolean): Record<TourName, NamedTour> {
	const offeredElementSteps = elementSteps.filter(
		({ id }) => offersBasicShows || id !== basicShowStep
	);
	return {
		workspace: { tour: new Tour(tourSteps.length), steps: tourSteps },
		lights: namedTour('lights', lightSteps),
		elements: namedTour('elements', offeredElementSteps),
		copies: namedTour('copies', copySteps),
		cues: namedTour('cues', cueSteps),
		stage: namedTour('stage', stageSteps),
		patterns: namedTour('patterns', patternSteps)
	};
}
