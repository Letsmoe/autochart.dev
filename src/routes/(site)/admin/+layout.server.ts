import { countOpenWork, openWorkFor } from '#lib/server/admin/overview.ts';
import { services } from '#lib/server/app.ts';
import { requireStaff } from '#lib/server/auth/guards.ts';
import type { LayoutServerLoad } from './$types';

/** Pages check for their right themselves too: a layout's check does not guard their data. */
export const load: LayoutServerLoad = async ({ locals }) => {
	const viewer = requireStaff(locals);
	return { openWork: openWorkFor(viewer, await countOpenWork(services().surreal)) };
};
