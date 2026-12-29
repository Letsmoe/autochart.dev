/** What of a challenge goes to visitors, to the site's pages and to the mod. */
import { services } from '#lib/server/app.ts';
import { toCard } from '#lib/server/levels/levelRecords.ts';
import { toPublicLevel, type PublicLevel } from '#lib/server/levels/publicApi.ts';
import type { ChallengeSummary, ChallengeView } from '#lib/shared/challenges.ts';
import { songLicences } from '#lib/shared/songLicences.ts';
import type { Challenge } from './challengeRecords';

export function summaryOf(challenge: Challenge): ChallengeSummary {
	return {
		id: challenge.id,
		title: challenge.title,
		songName: challenge.songName,
		songAuthorName: challenge.songAuthorName,
		songLicence: challenge.songLicence,
		songSource: challenge.songSource,
		phase: services().challenges.phaseOf(challenge),
		mappingStartsAt: challenge.mappingStartsAt.toISOString(),
		mappingEndsAt: challenge.mappingEndsAt.toISOString(),
		votingEndsAt: challenge.votingEndsAt.toISOString()
	};
}

/** `seed` orders the entries while their votes are not shown. */
export async function viewOf(challenge: Challenge, seed: string): Promise<ChallengeView> {
	const { entries, votes, winners } = await services().challenges.standing(challenge, seed);
	return {
		challenge: summaryOf(challenge),
		entries: entries.map((level) => ({
			level: toCard(level),
			votes: votes.get(level.id),
			winner: winners.includes(level.id)
		}))
	};
}

/** The current challenge for the start page; nothing if there is nothing to show of it. */
export async function startPageChallenge(seed: string): Promise<ChallengeView | undefined> {
	const current = await services().challenges.current();
	if (!current) return undefined;
	const view = await viewOf(current, seed);
	const { phase } = view.challenge;
	if (phase === 'voting' && view.entries.length === 0) return undefined;
	if (phase !== 'results') return view;
	const winners = view.entries.filter((entry) => entry.winner);
	if (winners.length === 0) return undefined;
	return { ...view, entries: winners };
}

/** The shape the mod reads. Fields may be added, but none changed or removed. */
export interface PublicChallenge {
	id: string;
	title: string;
	phase: string;
	songName: string;
	songAuthorName: string;
	songLicence: string;
	songLicenceUrl: string;
	songSourceUrl: string;
	mappingStartsAt: string;
	mappingEndsAt: string;
	votingEndsAt: string;
	pageUrl: string;
	entries: (PublicLevel & { votes: number | null; winner: boolean })[];
}

function voteCount(votes: Map<string, number>, levelId: string): number | null {
	const count = votes.get(levelId);
	if (count === undefined) return null;
	return count;
}

export async function publicChallenge(
	challenge: Challenge,
	seed: string
): Promise<PublicChallenge> {
	const { challenges, settings } = services();
	const { entries, votes, winners, phase } = await challenges.standing(challenge, seed);
	const { songSource, songLicence, ...summary } = summaryOf(challenge);
	return {
		...summary,
		phase,
		songLicence: songLicences[songLicence].name,
		songLicenceUrl: songLicences[songLicence].address,
		songSourceUrl: songSource,
		pageUrl: `${settings.origin}/challenges/${challenge.id}`,
		entries: entries.map((level) => ({
			...toPublicLevel(level, settings.origin),
			votes: voteCount(votes, level.id),
			winner: winners.includes(level.id)
		}))
	};
}
