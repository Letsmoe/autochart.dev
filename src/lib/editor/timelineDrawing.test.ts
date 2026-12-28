import { describe, expect, it } from 'vitest';
import { TempoMap } from '#lib/level/index.ts';
import { drawTimeline, itemAt, spectrogramHeight, waveBottom, type View } from './timelineDrawing';
import type { Item } from './timelineModel';

const lanesTop = waveBottom;
const laneHeight = 20;
const laneCount = 3000;

/** Takes every call of a canvas and keeps the texts and the colours of what is filled. */
function recorder() {
	const texts: string[] = [];
	const colors: string[] = [];
	const state: Record<string, unknown> = {
		fillText: (text: string) => texts.push(text),
		fillRect: () => colors.push(String(state.fillStyle))
	};
	const context = new Proxy(state, {
		get: (target, name: string) => target[name] || (() => {})
	});
	return { texts, colors, context: context as unknown as CanvasRenderingContext2D };
}

function light(lane: number): Item {
	return {
		object: { beat: 1 },
		glyph: 'light',
		lane,
		beat: 1,
		endBeat: 2,
		color: `lane ${lane}`,
		value: 0,
		lanes: 1,
		style: 'plain',
		brightness: 1
	};
}

function viewAt(scrollTop: number): View {
	return {
		width: 800,
		height: lanesTop + laneCount * laneHeight,
		scrollTop,
		shownHeight: 200,
		zoom: 100,
		cursorSeconds: 0,
		lanesTop,
		laneHeight,
		snap: 4,
		tempo: new TempoMap(120, [])
	};
}

function drawnAt(scrollTop: number) {
	const { texts, colors, context } = recorder();
	const view = viewAt(scrollTop);
	const lanes = Array.from({ length: laneCount }, (_, lane) => lane);
	drawTimeline(context, {
		view,
		model: { labels: lanes.map((lane) => `name ${lane}`), items: lanes.map(light) },
		selection: new Set(),
		peaks: undefined,
		spectrogram: [],
		sections: [],
		span: undefined,
		area: undefined,
		hoveredLane: -1
	});
	return {
		names: texts.filter((text) => text.startsWith('name')),
		lights: colors.filter((color) => color.startsWith('lane'))
	};
}

describe('a timeline with thousands of lanes', () => {
	it('draws those in sight and no others', () => {
		const { names, lights } = drawnAt(0);

		expect(names).toEqual([0, 1, 2, 3, 4, 5, 6].map((lane) => `name ${lane}`));
		expect(lights).toEqual([0, 1, 2, 3, 4, 5, 6].map((lane) => `lane ${lane}`));
	});

	it('draws others once it is scrolled, up to the last one', () => {
		expect(drawnAt(lanesTop + 1000 * laneHeight).names[0]).toBe('name 1000');
		expect(drawnAt(lanesTop + laneCount * laneHeight - 200).names.at(-1)).toBe('name 2999');
	});
});

describe('a timeline with a spectrogram', () => {
	const view = { ...viewAt(0), lanesTop: waveBottom + spectrogramHeight };
	const model = { labels: ['name'], items: [light(0)] };

	it('draws the parts in sight between the waveform and the lanes', () => {
		const drawn: unknown[][] = [];
		const { context } = recorder();
		context.drawImage = (...values: unknown[]) => void drawn.push(values);
		const [shown, later] = ['shown', 'later'] as unknown as OffscreenCanvas[];

		drawTimeline(context, {
			view,
			model,
			selection: new Set(),
			peaks: undefined,
			spectrogram: [
				{ picture: shown, startSeconds: 0, endSeconds: 2 },
				{ picture: later, startSeconds: 20, endSeconds: 22 }
			],
			sections: [],
			span: undefined,
			area: undefined,
			hoveredLane: -1
		});

		// The cursor, at the song's start, is at 30% of the 680 pixels beside the names
		expect(drawn).toEqual([[shown, 324, waveBottom, 200, spectrogramHeight]]);
	});

	it('finds items where the lanes have moved to', () => {
		const itemX = 324 + 50;

		expect(itemAt(view, model, itemX, view.lanesTop + 5)).toBe(model.items[0]);
		expect(itemAt(view, model, itemX, waveBottom + 5)).toBeUndefined();
	});
});
