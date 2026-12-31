import { redirect } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';
import { answer } from '#lib/server/apiResponse.ts';
import { requirePageUser } from '#lib/server/auth/guards.ts';
import type { RequestHandler } from './$types';

/** Leads to Discord, which sends the user back to `callback`. */
export const GET: RequestHandler = ({ locals, url }) =>
	answer(() => {
		const user = requirePageUser(locals, url);
		redirect(303, services().discordLinks.consentAddress(user.id), { external: true });
	});
