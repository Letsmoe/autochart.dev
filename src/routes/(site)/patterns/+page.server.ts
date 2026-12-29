import { services } from '#lib/server/app.ts';
import { searchPatterns } from '#lib/server/patterns/patternRecords.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const found = await searchPatterns(services().surreal, url.searchParams);
	const text = url.searchParams.get('query') || '';
	const page = Math.max(0, Math.floor(Number(url.searchParams.get('page')) || 0));
	return { ...found, search: { text, page } };
};
