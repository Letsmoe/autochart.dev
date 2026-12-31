import { redirect } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';
import { requirePageUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

/** Where Discord sends the user back to. Without a code they have declined. */
export const GET: RequestHandler = async ({ locals, url }) => {
	const user = requirePageUser(locals, url);
	const { discordLinks, limits } = services();
	const code = url.searchParams.get('code');
	const state = url.searchParams.get('state') || '';
	if (!code) redirect(303, '/friends');
	if (!limits.discordLinks.allow(user.id)) redirect(303, '/friends?discord=failed');
	try {
		await discordLinks.link(user.id, { code, state });
	} catch (error) {
		if (!(error instanceof RequestError)) throw error;
		redirect(303, '/friends?discord=failed');
	}
	redirect(303, '/friends?discord=linked');
};
