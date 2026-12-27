import { services } from '#lib/server/app.ts';
import { visitorOf } from '#lib/server/visitor.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	const { donationUrl, offersBasicShows } = services().settings;
	return { user: visitorOf(locals), donationUrl, offersBasicShows };
};
