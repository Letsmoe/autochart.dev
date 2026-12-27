/** All tours of the editor. */
import { basicShowStep, elementSteps } from './elementSteps';
import { lightSteps } from './lightSteps';
import { tourSteps, type TourStep } from './steps';
import { Tour, tutorialSeenKey } from './tour.svelte';

export interface NamedTour {
	tour: Tour;
	steps: TourStep[];
}

export function createTours(offersBasicShows: boolean) {
	const offeredElementSteps = elementSteps.filter(
		({ id }) => offersBasicShows || id !== basicShowStep
	);
	return {
		workspace: { tour: new Tour(tourSteps.length), steps: tourSteps },
		lights: { tour: new Tour(lightSteps.length, `${tutorialSeenKey}-lights`), steps: lightSteps },
		elements: {
			tour: new Tour(offeredElementSteps.length, `${tutorialSeenKey}-elements`),
			steps: offeredElementSteps
		}
	} satisfies Record<string, NamedTour>;
}
