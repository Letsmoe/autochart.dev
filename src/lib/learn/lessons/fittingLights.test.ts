import { describe, expect, it } from 'vitest';
import { beatmapOf, light } from '../notation.ts';
import type { BasicEvent } from '#lib/level/index.ts';
import { messages } from './checking.ts';
import { fittingLights } from './fittingLights.ts';

const crashes = [light(4, 0), light(4, 1), light(12, 2), light(12, 3)];

function lit(events: BasicEvent[]) {
	return beatmapOf({ notes: fittingLights.start().notes, basicEvents: events });
}

describe('lights that fit', () => {
	it('accepts the shipped solution', () => {
		expect(messages(fittingLights, fittingLights.solution())).toEqual([]);
	});

	it('accepts other good solutions', () => {
		const calm = [...crashes, light(8, 4), light(16, 4)];
		const busy = [...crashes, ...[6, 8.5, 10, 14, 17, 19].map((beat) => light(beat, 2, 3))];
		expect(messages(fittingLights, lit(calm))).toEqual([]);
		expect(messages(fittingLights, lit(busy))).toEqual([]);
	});

	it('names the dark bar and the small crash', () => {
		const found = messages(fittingLights, lit([light(4, 0), light(8, 0), light(12, 0)]));
		expect(found).toContain('The bar at beat 16 stays dark.');
		expect(found).toContain('The crash at beat 4 is small. Light two or more lanes there.');
	});

	it('refuses flashing that is too fast', () => {
		const strobe = [4, 4.25, 4.5].map((beat) => light(beat, 4));
		const found = messages(fittingLights, lit([...crashes, light(8, 4), light(16, 4), ...strobe]));
		expect(found).toContain('The light flashes too fast at beat 4.5.');
	});

	it('refuses lights where nothing plays', () => {
		const found = messages(fittingLights, lit([...crashes, light(8, 4), light(16.25, 4)]));
		expect(found).toEqual(['A light changes at beat 16.25, but nothing plays there.']);
	});
});
