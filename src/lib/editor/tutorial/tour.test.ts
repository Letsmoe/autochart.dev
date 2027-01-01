import { describe, expect, it } from 'vitest';
import { emptyShow } from '#lib/elements/model.ts';
import { actions } from '../hotkeys/actions';
import { cardPosition } from './placement';
import type { Snapshot } from './steps';
import { Tour, tutorialSeenKey } from './tour.svelte';
import { tourPictureOf } from './tourPictures';
import { createTours, type TourName } from './tours';

const allSteps = Object.values(createTours(true)).flatMap(({ steps }) => steps);

function memory() {
	const items = new Map<string, string>();
	return {
		getItem: (key: string) => items.get(key) || null,
		setItem: (key: string, value: string) => void items.set(key, value)
	};
}

function snapshot(change: Partial<Snapshot> = {}): Snapshot {
	return {
		playing: false,
		seconds: 0,
		tool: 'left',
		direction: 1,
		objects: [],
		selection: new Set(),
		mode: 'notes',
		tab: 'edit',
		helping: false,
		hoveredLight: undefined,
		brush: { color: 0, style: 'on', brightness: 1 },
		lightCount: 0,
		span: undefined,
		show: emptyShow,
		elementCount: 0,
		cueCount: 0,
		chosenElementCount: 0,
		stageName: 'DefaultEnvironment',
		colors: '',
		snap: 4,
		isLooping: false,
		joinedCount: 0,
		speedChangeCount: 0,
		isRotating: false,
		laneRotation: 0,
		isExtended: false,
		hasTiedSides: false,
		...change
	};
}

function watchOf(id: string, start = snapshot()) {
	return allSteps.find((step) => step.id === id)!.watch!(start);
}

describe('tour', () => {
	it('opens by itself once per browser, and again on request', () => {
		const storage = memory();
		const tour = new Tour(3);
		tour.startOnFirstVisit(storage);
		expect(tour.index).toBe(0);
		expect(storage.getItem(tutorialSeenKey)).not.toBeNull();
		tour.leave();
		tour.startOnFirstVisit(storage);
		expect(tour.index).toBeUndefined();
		tour.start();
		expect(tour.index).toBe(0);
	});

	it('goes forward and back and ends after the last step', () => {
		const tour = new Tour(3);
		tour.start();
		tour.back();
		expect(tour.index).toBe(0);
		tour.next();
		tour.next();
		expect(tour.index).toBe(2);
		tour.next();
		expect(tour.index).toBeUndefined();
	});

	it('skips a missing step the way it was going', () => {
		const tour = new Tour(4);
		tour.start();
		tour.next();
		tour.skipStep();
		expect(tour.index).toBe(2);
		tour.back();
		tour.skipStep();
		expect(tour.index).toBe(0);
		tour.skipStep();
		expect(tour.index).toBe(1);
	});
});

describe('tour steps', () => {
	it('speak of basic shows only where those are offered', () => {
		const targetsOf = (offersBasicShows: boolean) =>
			createTours(offersBasicShows).elements.steps.flatMap(({ targets }) => targets);
		expect(targetsOf(true)).toContain('basic-show');
		expect(targetsOf(false)).not.toContain('basic-show');
	});

	it('have a picture each', () => {
		const names = Object.keys(createTours(true)) as TourName[];
		const found = names.map(tourPictureOf);
		expect(found).not.toContain(undefined);
		expect(new Set(found).size).toBe(names.length);
	});

	it('names only actions that exist', () => {
		const known = new Set(actions.map((action) => action.id));
		const named = allSteps.flatMap((step) =>
			step.text.filter((part) => typeof part !== 'string').map((part) => part.action)
		);
		expect(named.filter((action) => !known.has(action))).toEqual([]);
	});

	it('waits for playing and pausing', () => {
		const watch = watchOf('play');
		expect(watch(snapshot())).toBe(false);
		expect(watch(snapshot({ playing: true, seconds: 1 }))).toBe(false);
		expect(watch(snapshot({ seconds: 1 }))).toBe(true);
	});

	it('counts only what was done since the step began', () => {
		const kept = { beat: 1 };
		const watch = watchOf('place', snapshot({ objects: [kept] }));
		expect(watch(snapshot({ objects: [kept] }))).toBe(false);
		expect(watch(snapshot({ objects: [kept, { beat: 2 }] }))).toBe(true);
	});

	it('takes a moved note for a change, but not a new selection', () => {
		const note = { beat: 1 };
		const watch = watchOf('note-move', snapshot({ objects: [note] }));
		expect(watch(snapshot({ objects: [note], selection: new Set([note]) }))).toBe(false);
		expect(watch(snapshot({ objects: [{ ...note }] }))).toBe(true);
	});

	it('gives every step an id of its own', () => {
		const ids = allSteps.map(({ id }) => id);
		expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
	});

	it('wants two different lights pointed at', () => {
		const watch = watchOf('light-rows');
		expect(watch(snapshot({ hoveredLight: 'Back lights' }))).toBe(false);
		expect(watch(snapshot())).toBe(false);
		expect(watch(snapshot({ hoveredLight: 'Back lights' }))).toBe(false);
		expect(watch(snapshot({ hoveredLight: 'Left lasers' }))).toBe(true);
	});

	it('waits for a new cue, not for those that were there', () => {
		const watch = watchOf('element-cue', snapshot({ cueCount: 2 }));
		expect(watch(snapshot({ cueCount: 2 }))).toBe(false);
		expect(watch(snapshot({ cueCount: 3 }))).toBe(true);
	});

	it('wants both tabs opened', () => {
		const watch = watchOf('tabs');
		expect(watch(snapshot({ tab: 'difficulty' }))).toBe(false);
		expect(watch(snapshot({ tab: 'stage' }))).toBe(true);
	});
});

describe('place of the card', () => {
	const card = { width: 320, height: 200 };
	const viewport = { width: 1164, height: 978 };

	it('stands beside the spot', () => {
		const left = { left: 0, top: 50, width: 800, height: 500 };
		expect(cardPosition(left, card, viewport)).toEqual({ left: 814, top: 50 });
		const right = { left: 812, top: 50, width: 352, height: 500 };
		expect(cardPosition(right, card, viewport)).toEqual({ left: 478, top: 50 });
		const bottom = { left: 0, top: 640, width: 1164, height: 338 };
		expect(cardPosition(bottom, card, viewport)).toEqual({ left: 8, top: 426 });
	});

	it('never leaves the window', () => {
		const everything = { left: 0, top: 0, width: 1164, height: 978 };
		const position = cardPosition(everything, card, viewport);
		expect(position.left + card.width).toBeLessThanOrEqual(viewport.width);
		expect(position.top + card.height).toBeLessThanOrEqual(viewport.height);
		const small = cardPosition(undefined, card, { width: 300, height: 180 });
		expect(small).toEqual({ left: 8, top: 8 });
	});
});
