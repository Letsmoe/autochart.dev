import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import type { RequestHandler } from './$types';

/** Forgets the linked Discord account. */
export const DELETE: RequestHandler = ({ locals }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		await services().discordLinks.unlink(user.id);
		return json({});
	});
