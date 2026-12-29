import { json } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';
import { searchPatterns } from '#lib/server/patterns/patternRecords.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) =>
	json(await searchPatterns(services().surreal, url.searchParams));
