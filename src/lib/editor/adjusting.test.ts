import { describe, expect, it } from 'vitest';
import type { ColorBox, EventGroup, Wall } from '#lib/level/index.ts';
import { adjusted } from './adjusting';
import { lookOfGroup, newEvent } from './lighting';

describe('changing an object step by step', () => {
	it('makes walls longer and shorter by lines of the grid', () => {
		const wall: Wall = { beat: 1, x: 0, y: 0, width: 1, height: 5, duration: 1 };
		const short: Wall = { ...wall, duration: 0.1 };
		expect(adjusted(wall, 'walls', 1, 4)).toMatchObject({ beat: 1, duration: 1.25 });
		expect(adjusted(wall, 'walls', -9, 4)).toMatchObject({ duration: 0.25 });
		expect(adjusted(short, 'walls', -1, 4)).toMatchObject({ duration: 0.1 });
	});

	it('changes the brightness of lights and the value of the others', () => {
		const light = { beat: 1, type: 2, value: 5, floatValue: 1 };
		expect(adjusted(light, 'basicEvents', -2, 4)).toEqual({ ...light, floatValue: 0.8 });
		expect(adjusted(light, 'basicEvents', 20, 4)).toMatchObject({ floatValue: 1.5 });
		const speed = { beat: 1, type: 12, value: 1, floatValue: 1 };
		expect(adjusted(speed, 'basicEvents', 3, 4)).toEqual({ ...speed, value: 4 });
		expect(adjusted(speed, 'basicEvents', -3, 4)).toMatchObject({ value: 0 });
	});

	it('keeps the kind of light of a group', () => {
		const brush = { color: 1, style: 'flash', brightness: 1 } as const;
		const group = newEvent({ kind: 'group', name: 'Wings', group: 1 }, 1, brush, 0);
		const next = adjusted(group, 'colorGroups', -5, 4) as EventGroup<ColorBox>;
		expect(lookOfGroup(next)?.style).toBe('flash');
		expect(next.boxes[0].steps[1].brightness).toBeLessThan(1);
	});

	it('makes notes faster or slower from an event on', () => {
		const event = { beat: 1, change: 2, easing: 0, usePrevious: 1 };
		const faster = { ...event, change: 2.5, usePrevious: 0 };
		expect(adjusted(event, 'jumpSpeedEvents', 1, 4)).toEqual(faster);
	});

	it('leaves notes alone', () => {
		const note = { beat: 1 };
		expect(adjusted(note, 'notes', 1, 4)).toBe(note);
	});
});
