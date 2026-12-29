/**
 * The badges there are. A new one needs an entry here, a rule in `server/badges/badgeRules.ts` and a drawing
 * in `components/badges/BadgeArt.svelte`.
 */
export const badges = {
	firstLevel: { name: 'First level', description: 'Published a level', isFromPlays: false },
	byHand: { name: 'By hand', description: 'Published a level made by hand', isFromPlays: false },
	tenByHand: {
		name: 'Ten by hand',
		description: '10 levels made by hand, each to another song',
		isFromPlays: false
	},
	wellLiked: {
		name: 'Well liked',
		description: 'Others rated a level of theirs well',
		isFromPlays: false
	},
	crowd: { name: 'Crowd', description: '10 players played one of their levels', isFromPlays: true },
	fullCombo: {
		name: 'Full combo',
		description: 'A full combo on a leaderboard',
		isFromPlays: true
	},
	sharp: { name: 'Sharp', description: '95% accuracy on a leaderboard', isFromPlays: true }
} satisfies Record<string, { name: string; description: string; isFromPlays: boolean }>;

export type BadgeId = keyof typeof badges;

export const badgeIds = Object.keys(badges) as BadgeId[];

export const badgeRequirements = {
	/** Of the busiest difficulty, so that a near empty level earns nothing. */
	levelNotes: 50,
	levelSeconds: 30,
	levelsByHand: 10,
	upRatings: 5,
	ratingScore: 0.5,
	players: 10,
	playedNotes: 100,
	accuracy: 0.95
};
