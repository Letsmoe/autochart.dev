import { services } from '#lib/server/app.ts';
import { searchStages } from '#lib/server/stages/stageRecords.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const found = await searchStages(services().surreal, url.searchParams, locals.user);
	const text = url.searchParams.get('query') || '';
	const page = Math.max(0, Math.floor(Number(url.searchParams.get('page')) || 0));
	return { ...found, search: { text, page } };
};
