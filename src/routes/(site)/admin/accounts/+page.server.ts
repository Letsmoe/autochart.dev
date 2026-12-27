import { findAccounts } from '#lib/server/admin/accounts.ts';
import { services } from '#lib/server/app.ts';
import { requireAdmin } from '#lib/server/auth/guards.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireAdmin(locals);
	const search = (url.searchParams.get('search') || '').slice(0, 200);
	const onlySuspended = url.searchParams.has('suspended');
	const accounts = await findAccounts(services().surreal, search, onlySuspended);
	return { accounts, search, onlySuspended };
};
