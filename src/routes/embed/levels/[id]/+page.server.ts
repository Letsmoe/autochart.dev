import { error } from '@sveltejs/kit';
import { toCard } from '#lib/server/levels/levelRecords.ts';
import { findShareableLevel } from '#lib/server/levels/sharing.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const level = await findShareableLevel(params.id);
	if (!level) error(404, 'There is no such level.');
	return { level: toCard(level) };
};
