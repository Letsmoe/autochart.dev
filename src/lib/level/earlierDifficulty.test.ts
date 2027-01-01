import { describe, expect, it } from 'vitest';
import { withAllLists } from './earlierDifficulty';
import { emptyBeatmap, type Beatmap, type Difficulty } from './model';

describe('difficulties from before there were all of today’s lists', () => {
	it('get the missing ones and keep their turns', () => {
		const beatmap: Partial<Beatmap> = emptyBeatmap();
		delete beatmap.jumpSpeedEvents;
		delete beatmap.rotationEvents;
		beatmap.unknown = { rotationEvents: [{ b: 2, e: 0, r: 15 }] };
		const stored = { characteristic: '360Degree', beatmap } as Difficulty;
		expect(withAllLists(stored).beatmap).toEqual({
			...emptyBeatmap(),
			rotationEvents: [{ beat: 2, late: 0, degrees: 15 }]
		});
	});
});
