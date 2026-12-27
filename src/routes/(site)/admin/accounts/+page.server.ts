import { accountFor, findAccounts } from '#lib/server/admin/accounts.ts';
import { services } from '#lib/server/app.ts';
import { may, requirePermission } from '#lib/server/auth/guards.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const viewer = requirePermission(locals, 'accounts');
	const search = (url.searchParams.get('search') || '').slice(0, 200);
	const onlySuspended = url.searchParams.has('suspended');
	const searchesAddresses = may(viewer, 'addresses');
	const found = await findAccounts(services().surreal, search, onlySuspended, {
		searchesAddresses
	});
	const accounts = found.map((account) => accountFor(viewer, account));
	return { accounts, search, onlySuspended };
};
