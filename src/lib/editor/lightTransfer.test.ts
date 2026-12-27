import { describe, expect, it } from 'vitest';
import { emptyBeatmap, type BasicEvent, type Beatmap, type Level } from '#lib/level/index.ts';
import { stageInfo, stages } from '#lib/preview/stages/catalog.ts';
import { eventValue } from './lighting';
import { lightsFit, withCarriedLights } from './lightTransfer';

const classic = 'DefaultEnvironment';
const grouped = 'WeaveEnvironment';

function light(beat: number, type: number, value: number, floatValue = 1): BasicEvent {
	return { beat, type, value, floatValue };
}

function levelWith(beatmap: Partial<Beatmap>): Level {
	const difficulty = { name: 'Expert', beatmap: { ...emptyBeatmap(), ...beatmap } };
	return { info: {}, difficulties: [difficulty], files: new Map() } as unknown as Level;
}

function carry(beatmap: Partial<Beatmap>, from: string, to: string): Beatmap {
	return withCarriedLights(levelWith(beatmap), from, to).difficulties[0].beatmap;
}

function namesAt(beatmap: Beatmap, beat: number): string[] {
	const { groups } = stageInfo(grouped);
	return beatmap.colorGroups
		.filter((event) => event.beat === beat)
		.map((event) => groups.find((group) => group.id === event.group)?.name || '');
}

describe('carrying lights over to another stage', () => {
	it('changes nothing between classic stages', () => {
		const level = levelWith({ basicEvents: [light(1, 0, 5)] });

		expect(lightsFit(classic, 'BillieEnvironment')).toBe(true);
		expect(withCarriedLights(level, classic, 'BillieEnvironment')).toBe(level);
	});

	it('lights the lamps on the same side, with the same colour and brightness', () => {
		const events = [light(1, 2, eventValue(0, 'on'), 0.6), light(2, 3, eventValue(1, 'on'))];
		const result = carry({ basicEvents: events }, classic, grouped);

		expect(result.basicEvents).toEqual([]);
		expect(namesAt(result, 1).length).toBeGreaterThan(0);
		expect(namesAt(result, 1).every((name) => name.includes('Left'))).toBe(true);
		expect(namesAt(result, 2).every((name) => name.includes('Right'))).toBe(true);
		const [first] = result.colorGroups[0].boxes[0].steps;
		expect(first).toMatchObject({ color: 0, brightness: 0.6, transition: 0 });
	});

	it('ends a fade before the next light of the same lamps', () => {
		const events = [light(1, 2, eventValue(0, 'fade')), light(1.5, 2, eventValue(1, 'on'))];
		const result = carry({ basicEvents: events }, classic, grouped);

		const steps = result.colorGroups[0].boxes[0].steps;
		expect(steps).toHaveLength(2);
		expect(steps[1].beat).toBeLessThan(0.5);
	});

	it('uses lamps for every place on every stage with lamp groups', () => {
		const events = [0, 1, 2, 3, 4].map((type) => light(type, type, eventValue(0, 'on')));
		const stagesWithGroups = stages.filter((stage) => stage.lighting === 'groups');

		for (const { environmentName } of stagesWithGroups) {
			const { colorGroups } = carry({ basicEvents: events }, classic, environmentName);
			const beats = new Set(colorGroups.map((event) => event.beat));
			expect([environmentName, beats.size]).toEqual([environmentName, 5]);
		}
	});

	it('comes back to a classic stage as it was', () => {
		const events = [
			light(1, 2, eventValue(0, 'on'), 0.5),
			light(2, 3, eventValue(1, 'transition')),
			light(3, 2, 0, 0)
		];
		const there = carry({ basicEvents: events }, classic, grouped);
		const back = carry(there, grouped, classic);

		expect(back.colorGroups).toEqual([]);
		expect(back.basicEvents).toEqual(events);
	});

	it('leaves the notes and the second colours alone', () => {
		const boostEvents = [{ beat: 4, on: true }];
		const result = carry({ boostEvents, basicEvents: [light(1, 0, 5)] }, classic, grouped);

		expect(result.boostEvents).toEqual(boostEvents);
	});
});
