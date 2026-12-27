import { services } from '#lib/server/app.ts';
import { parsePage } from '#lib/server/moderation/reportQueue.ts';
import { readBadges } from '#lib/server/profiles/profileRecords.ts';
import { parseScope } from '#lib/server/rankings/boardRequest.ts';
import type { PageServerLoad } from './$types';

const searchLength = 50;

export const load: PageServerLoad = async ({ locals, url }) => {
	const scope = parseScope(url.searchParams);
	const page = parsePage(url.searchParams);
	const search = (url.searchParams.get('search') || '').trim().slice(0, searchLength);
	const { rankings, surreal } = services();
	const viewerId = locals.user?.id;
	const board = await rankings.boards.playerBoard({ scope, page, search, viewerId });
	const shown = board.places.map(({ playerId }) => playerId);
	if (viewerId !== undefined) shown.push(viewerId);
	return { scope, page, search, board, badges: await readBadges(surreal, shown) };
};
