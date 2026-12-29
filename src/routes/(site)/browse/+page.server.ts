import { services } from '#lib/server/app.ts';
import {
	parseSearchFilters,
	searchLevels,
	usedStages,
	type SearchFilters
} from '#lib/server/levels/search.ts';
import {
	readAdvice,
	readFits,
	suggestLevels,
	type Suggestions
} from '#lib/server/rankings/difficultyAdvice.ts';
import { setDifficultyAdvice } from '#lib/server/rankings/participationActions.ts';
import { listOpenLevels } from '#lib/server/sharing/openLevelList.ts';
import type { Actions, PageServerLoad } from './$types';

const noSuggestions: Suggestions = { nextSteps: [], comfortable: [] };

/** The levels that are still being made, instead of the finished ones. */
async function loadUnfinished(filters: SearchFilters) {
	const { surreal, sharedLevels } = services();
	const live = await sharedLevels.rooms.live();
	const found = await listOpenLevels(surreal, live, filters.page, filters);
	return {
		openLevels: found.levels,
		levels: [],
		page: found.page,
		pageCount: found.pageCount,
		fits: {},
		rightForYou: undefined
	};
}

async function loadFinished(filters: SearchFilters, userId: string | undefined, sort: string) {
	const { surreal } = services();
	if (userId === undefined) {
		const result = await searchLevels(surreal, filters);
		return { openLevels: undefined, ...result, fits: {}, rightForYou: undefined };
	}
	const advice = await readAdvice(surreal, userId, new Date());
	if (sort !== 'rightForYou') {
		const result = await searchLevels(surreal, filters);
		const levelIds = result.levels.map(({ id }) => id);
		const fits = await readFits(surreal, advice, levelIds);
		return { openLevels: undefined, ...result, fits, rightForYou: undefined };
	}
	let suggestions = noSuggestions;
	if (advice.state === 'on' && advice.isKnown) {
		suggestions = await suggestLevels(surreal, userId, advice.stars, filters);
	}
	const found = [...suggestions.nextSteps, ...suggestions.comfortable];
	const levels = found.map(({ level }) => level);
	const levelIds = levels.map(({ id }) => id);
	const fits = await readFits(surreal, advice, levelIds);
	const rightForYou = { advice, ...suggestions };
	return { openLevels: undefined, levels, page: 1, pageCount: 1, fits, rightForYou };
}

export const load: PageServerLoad = async ({ url, locals }) => {
	const filters = parseSearchFilters(url.searchParams);
	const stages = await usedStages(services().surreal);
	if (url.searchParams.get('state') === 'unfinished') {
		return { filters, stages, ...(await loadUnfinished(filters)) };
	}
	const sort = url.searchParams.get('sort') || '';
	return { filters, stages, ...(await loadFinished(filters, locals.user?.id, sort)) };
};

export const actions: Actions = {
	difficulty: setDifficultyAdvice
};
