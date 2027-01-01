import { describe, expect, it } from 'vitest';
import { emptyBeatmap, type BasicEvent } from '#lib/level/index.ts';
import { stages } from '#lib/preview/stages/catalog.ts';
import { tracksOf } from './lighting';
import { partnerOf, withPartners } from './sides';

function event(beat: number, type: number): BasicEvent {
	return { beat, type, value: 1, floatValue: 1 };
}

describe('the two sides of the stage', () => {
	it('knows the other side of lasers and their speeds', () => {
		const tracks = tracksOf('DefaultEnvironment');
		const names = tracks.map((track) => partnerOf(track, tracks)?.name);
		expect(names).toEqual([
			undefined,
			undefined,
			'Right lasers',
			'Left lasers',
			undefined,
			undefined,
			undefined,
			'Right laser speed',
			'Left laser speed',
			undefined
		]);
	});

	it('pairs light groups both ways on every stage', () => {
		for (const { environmentName } of stages) {
			const tracks = tracksOf(environmentName);
			for (const track of tracks) {
				const partner = partnerOf(track, tracks);
				if (partner !== undefined) {
					expect(partnerOf(partner, tracks)).toBe(track);
				}
			}
		}
		const weave = tracksOf('WeaveEnvironment');
		expect(partnerOf(weave[0], weave)).toBe(weave[1]);
		expect(partnerOf(weave[12], weave)).toBeUndefined();
	});

	it('adds what the other side does at the same beat', () => {
		const [left, right, later, back] = [event(1, 2), event(1, 3), event(2, 3), event(1, 0)];
		const beatmap = { ...emptyBeatmap(), basicEvents: [left, right, back, later] };
		const tracks = tracksOf('DefaultEnvironment');
		expect(withPartners(beatmap, tracks, [left])).toEqual(new Set([left, right]));
		expect(withPartners(beatmap, tracks, [later, back])).toEqual(new Set([later, back]));
	});
});
