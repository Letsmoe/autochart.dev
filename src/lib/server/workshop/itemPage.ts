/** What the pages of sabers, stages, patterns and shapes show beside the thing itself. */
import type { RequestEvent } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';
import { levelsUsing, type LevelUses } from '#lib/server/levels/levelUses.ts';
import { readMaker } from '#lib/server/profiles/makers.ts';

type ItemEvent = Pick<RequestEvent<{ id: string }>, 'locals' | 'params' | 'url'>;

export function loadUsage({ locals, params, url }: ItemEvent, field: keyof LevelUses) {
	const use = { field, id: params.id };
	return levelsUsing(services().surreal, use, locals.user, url.searchParams.get('page'));
}

export function loadMaker(
	{ locals }: ItemEvent,
	{ ownerId, ownerName }: { ownerId: string; ownerName: string }
) {
	return readMaker(services().surreal, { id: ownerId, name: ownerName }, locals.user);
}
