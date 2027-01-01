import { describe, expect, it } from 'vitest';
import { emptyBeatmap, type BasicEvent } from '#lib/level/index.ts';
import { tracksOf } from './lighting';
import { gridLines, withLights } from './lightPlacing';

const brush = { color: 1, style: 'on', brightness: 0.5 } as const;
const [, , leftLasers, rightLasers] = tracksOf('DefaultEnvironment');

describe('placing lights', () => {
	it('puts one event on each line of the grid', () => {
		expect(gridLines(1, 2, 4)).toEqual([1, 1.25, 1.5, 1.75, 2]);
		expect(gridLines(2, 1.5, 4)).toEqual([1.5, 1.75, 2]);
		expect(gridLines(3, 3, 4)).toEqual([3]);
	});

	it('replaces what is at the same beats of the same tracks', () => {
		const event = (beat: number, type: number): BasicEvent => ({
			beat,
			type,
			value: 5,
			floatValue: 1
		});
		const kept = [event(1, 0), event(1.1, 2), event(4, 3)];
		const basicEvents = [kept[0], event(1, 2), kept[1], event(2, 3), kept[2]];
		const edit = withLights({ ...emptyBeatmap(), basicEvents }, [leftLasers, rightLasers], [1, 2], {
			brush,
			value: 1
		});
		const after = edit.beatmap.basicEvents;
		expect(after).toHaveLength(7);
		expect(after).toEqual(expect.arrayContaining(kept));
		expect(after.filter((item) => edit.selection.has(item))).toEqual([
			{ beat: 1, type: 2, value: 1, floatValue: 0.5 },
			{ beat: 1, type: 3, value: 1, floatValue: 0.5 },
			{ beat: 2, type: 2, value: 1, floatValue: 0.5 },
			{ beat: 2, type: 3, value: 1, floatValue: 0.5 }
		]);
	});
});
