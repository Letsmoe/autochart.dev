import { describe, expect, it } from 'vitest';
import { levelHolders, playHolders, type CountedLevel, type CountedPlay } from './badgeRules';

function level(changes: Partial<CountedLevel> = {}): CountedLevel {
	return {
		ownerId: 'mapper',
		songHash: 'song',
		aiGenerated: false,
		upCount: 0,
		score: 0,
		...changes
	};
}

function play(changes: Partial<CountedPlay> = {}): CountedPlay {
	return {
		userId: 'player',
		levelId: 'level',
		authorId: 'mapper',
		accuracy: 0.8,
		missCount: 3,
		maxCombo: 40,
		noteCount: 120,
		...changes
	};
}

function songs(count: number): CountedLevel[] {
	return Array.from({ length: count }, (_, index) => level({ songHash: `song${index}` }));
}

const everybody = new Set(['player', 'mapper']);

describe('badges for levels', () => {
	it('tell generated levels from those made by hand', () => {
		const holders = levelHolders([level({ aiGenerated: true })]);
		expect([...holders.firstLevel]).toEqual(['mapper']);
		expect([...holders.byHand]).toEqual([]);
		expect([...levelHolders([level()]).byHand]).toEqual(['mapper']);
	});

	it('take ten songs for ten levels by hand', () => {
		expect(levelHolders(songs(9)).tenByHand.size).toBe(0);
		expect(levelHolders(songs(10)).tenByHand.size).toBe(1);
		const oneSong = Array.from({ length: 20 }, () => level());
		expect(levelHolders(oneSong).tenByHand.size).toBe(0);
	});

	it('need several good ratings, not one', () => {
		expect(levelHolders([level({ upCount: 4, score: 0.51 })]).wellLiked.size).toBe(0);
		expect(levelHolders([level({ upCount: 5, score: 0.3 })]).wellLiked.size).toBe(0);
		expect(levelHolders([level({ upCount: 5, score: 0.57 })]).wellLiked.size).toBe(1);
	});
});

describe('badges from plays', () => {
	it('are for a full combo and for 95 %', () => {
		const full = play({ missCount: 0, maxCombo: 120 });
		expect(playHolders([full], everybody).fullCombo.size).toBe(1);
		expect(playHolders([play({ missCount: 0, maxCombo: 90 })], everybody).fullCombo.size).toBe(0);
		expect(playHolders([play({ accuracy: 0.95 })], everybody).sharp.size).toBe(1);
		expect(playHolders([play({ accuracy: 0.9499 })], everybody).sharp.size).toBe(0);
	});

	it('are not for a level of one’s own or a tiny one', () => {
		const own = play({ userId: 'mapper', accuracy: 1, missCount: 0, maxCombo: 120 });
		const tiny = play({ accuracy: 1, missCount: 0, maxCombo: 10, noteCount: 10 });
		const holders = playHolders([own, tiny], everybody);
		expect(holders.fullCombo.size + holders.sharp.size).toBe(0);
	});

	it('count the other players of a level once each', () => {
		const players = Array.from({ length: 10 }, (_, index) => play({ userId: `player${index}` }));
		expect([...playHolders(players, everybody).crowd]).toEqual(['mapper']);
		const nine = [...players.slice(1), players[1], play({ userId: 'mapper' })];
		expect(playHolders(nine, everybody).crowd.size).toBe(0);
	});

	it('only go to those who take part in the leaderboards', () => {
		const players = Array.from({ length: 10 }, (_, index) =>
			play({ userId: `player${index}`, accuracy: 0.99 })
		);
		const holders = playHolders(players, new Set(['player0']));
		expect(holders.crowd.size).toBe(0);
		expect([...holders.sharp]).toEqual(['player0']);
	});
});
