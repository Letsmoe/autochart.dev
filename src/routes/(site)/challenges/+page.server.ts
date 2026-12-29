import { services } from '#lib/server/app.ts';
import { listChallenges, type Challenge } from '#lib/server/challenges/challengeRecords.ts';
import { viewOf } from '#lib/server/challenges/challengeViews.ts';
import type { PageServerLoad } from './$types';

/** Only the winners are listed here, so their order needs no seed of its own. */
async function withWinners(challenge: Challenge) {
	const view = await viewOf(challenge, challenge.id);
	return { ...view, entries: view.entries.filter((entry) => entry.winner) };
}

export const load: PageServerLoad = async () => {
	const { surreal, challenges } = services();
	const started = (await listChallenges(surreal)).filter(
		(challenge) => challenges.phaseOf(challenge) !== 'upcoming'
	);
	return { views: await Promise.all(started.map(withWinners)) };
};
