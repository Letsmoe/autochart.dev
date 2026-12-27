import { error } from '@sveltejs/kit';
import { surql } from 'surrealdb';
import { services } from '#lib/server/app.ts';
import { queryFirst } from '#lib/server/db/client.ts';
import { listLevelsOfOwner, userRecord } from '#lib/server/levels/levelRecords.ts';
import { listListedSabersOf } from '#lib/server/sabers/saberRecords.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const { surreal } = services();
	const profile = await queryFirst<{ name: string; suspended: boolean }>(
		surreal,
		surql`SELECT name, suspended FROM ${userRecord(params.id)}`
	);
	if (!profile || profile.suspended) error(404, 'There is no such player.');
	return {
		id: params.id,
		name: profile.name,
		levels: await listLevelsOfOwner(surreal, params.id, true),
		sabers: await listListedSabersOf(surreal, params.id, 'saber'),
		shapes: await listListedSabersOf(surreal, params.id, 'shape')
	};
};
