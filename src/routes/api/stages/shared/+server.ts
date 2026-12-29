import { json } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';
import { searchStages } from '#lib/server/stages/stageRecords.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) =>
	json(await searchStages(services().surreal, url.searchParams, locals.user), {
		headers: { 'cache-control': 'private, no-store' }
	});
