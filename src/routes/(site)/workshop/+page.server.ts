import { services } from '#lib/server/app.ts';
import {
	parseWorkshopFilters,
	searchWorkshop,
	stagesBuiltOn
} from '#lib/server/workshop/workshopSearch.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const { surreal } = services();
	const filters = parseWorkshopFilters(url.searchParams, locals.user);
	const [found, stages] = await Promise.all([
		searchWorkshop(surreal, filters, locals.user),
		stagesBuiltOn(surreal)
	]);
	return { filters, stages, ...found };
};
