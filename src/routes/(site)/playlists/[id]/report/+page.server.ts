import { error } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { handled } from '#lib/server/formAction.ts';
import { parseReport } from '#lib/server/moderation/reports.ts';
import { canViewPlaylist, findPlaylist } from '#lib/server/playlists/playlistRecords.ts';
import { createPlaylistReport } from '#lib/server/playlists/playlistReports.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { passesTurnstile } from '#lib/server/security/turnstile.ts';
import type { Actions, PageServerLoad } from './$types';

async function viewable(id: string, user: SessionUser | undefined) {
	const playlist = await findPlaylist(services().surreal, id);
	if (!playlist || !canViewPlaylist(playlist, user)) return undefined;
	return playlist;
}

export const load: PageServerLoad = async ({ locals, params }) => {
	const playlist = await viewable(params.id, locals.user);
	if (!playlist) error(404, 'There is no such playlist.');
	return { playlist: { id: playlist.id, title: playlist.title } };
};

async function sendReport(locals: App.Locals, id: string, form: FormData) {
	const { surreal, settings, limits } = services();
	const playlist = await viewable(id, locals.user);
	if (!playlist) throw new RequestError(404, 'There is no such playlist.');
	const report = parseReport(form);
	if (!limits.reports.allow(locals.clientAddress)) {
		throw new RequestError(429, 'Too many reports. Try again in an hour.');
	}
	const token = form.get('cf-turnstile-response');
	if (!(await passesTurnstile(settings.turnstile, token, locals.clientAddress))) {
		throw new RequestError(400, 'The bot check failed. Reload the page and try again.');
	}
	await createPlaylistReport(surreal, playlist, report, locals.user?.id);
	return { sent: true };
}

export const actions: Actions = {
	default: async ({ locals, params, request }) => {
		const form = await request.formData();
		return handled(() => sendReport(locals, params.id, form));
	}
};
