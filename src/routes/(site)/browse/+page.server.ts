import { services } from '#lib/server/app.ts';
import { parseSearchFilters, searchLevels, usedStages } from '#lib/server/levels/search.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const { surreal } = services();
	const filters = parseSearchFilters(url.searchParams);
	const [result, stages] = await Promise.all([searchLevels(surreal, filters), usedStages(surreal)]);
	return { filters, stages, ...result };
};
