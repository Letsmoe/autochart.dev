import { services } from '#lib/server/app.ts';
import { requirePageUser } from '#lib/server/auth/guards.ts';
import { parsePlaylistSearch } from '#lib/server/playlists/playlistService.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const { playlists } = services();
	const search = parsePlaylistSearch(url.searchParams);
	const showsOwn = url.searchParams.get('show') === 'mine';
	if (!showsOwn) {
		return { showsOwn, text: search.text, ...(await playlists.search(search)) };
	}
	const user = requirePageUser(locals, url);
	const own = await playlists.listOwn(user.id);
	return { showsOwn, text: '', playlists: own, page: 1, pageCount: 1 };
};
