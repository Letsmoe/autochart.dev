import { json } from '@sveltejs/kit';
import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { parseHotkeys, readHotkeys, saveHotkeys } from '#lib/server/editorSettings.ts';
import type { RequestHandler } from './$types';

/** Also answers visitors without an account, whose editor keeps its settings in the browser. */
export const GET: RequestHandler = ({ locals }) =>
	answer(async () => {
		if (!locals.user) return json({ signedIn: false, hotkeys: {} });
		const hotkeys = await readHotkeys(services().surreal, locals.user.id);
		return json({ signedIn: true, hotkeys });
	});

export const PUT: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { hotkeys } = await readJson(request);
		await saveHotkeys(services().surreal, user.id, parseHotkeys(hotkeys));
		return new Response(null, { status: 204 });
	});
