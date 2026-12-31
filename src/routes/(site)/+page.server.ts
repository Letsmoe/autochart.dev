import { services } from '#lib/server/app.ts';
import { startPageChallenge } from '#lib/server/challenges/challengeViews.ts';
import { parseSearchFilters, searchLevels } from '#lib/server/levels/search.ts';
import { readBadges } from '#lib/server/profiles/profileRecords.ts';
import { parseWorkshopFilters, searchWorkshop } from '#lib/server/workshop/workshopSearch.ts';
import type { WorkshopItem } from '#lib/shared/workshop.ts';
import type { PageServerLoad } from './$types';

const levelsShown = 5;
const playersShown = 5;

async function topPlayers() {
	const { surreal, rankings } = services();
	const board = await rankings.boards.playerBoard({ scope: 'everyone', page: 0 });
	const places = board.places.slice(0, playersShown);
	const ids = places.map(({ playerId }) => playerId);
	return { places, badges: await readBadges(surreal, ids) };
}

/** The newest one, and the newest of another kind to show that there is more than one. */
function samplesOf(items: WorkshopItem[]): WorkshopItem[] {
	const [newest, ...others] = items;
	if (!newest) return [];
	const different = others.find(({ kind }) => kind !== newest.kind) || others[0];
	if (!different) return [newest];
	return [newest, different];
}

async function workshopSamples(user: App.Locals['user']) {
	const filters = parseWorkshopFilters(new URLSearchParams(), user);
	const { items, makers } = await searchWorkshop(services().surreal, filters, user);
	return { items: samplesOf(items), makers };
}

export const load: PageServerLoad = async ({ locals }) => {
	const { surreal, featuredPlayers } = services();
	const [{ levels }, top, workshop, featured, challenge] = await Promise.all([
		searchLevels(surreal, parseSearchFilters(new URLSearchParams())),
		topPlayers(),
		workshopSamples(locals.user),
		featuredPlayers.list(),
		startPageChallenge(locals.user?.id || locals.clientAddress)
	]);
	return { recommended: levels.slice(0, levelsShown), top, workshop, featured, challenge };
};
