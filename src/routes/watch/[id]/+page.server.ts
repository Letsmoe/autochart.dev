import { error, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { services } from '#lib/server/app.ts';
import { may } from '#lib/server/auth/guards.ts';
import { visitorOf } from '#lib/server/visitor.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, setHeaders }) => {
	const { openLevels } = services();
	setHeaders({ 'X-Robots-Tag': 'noindex' });
	const level = await openLevels.find(params.id, locals.user);
	if (level) {
		const { id, title, ownerId, ownerName } = level;
		return {
			level: { id, title, owner: { id: ownerId, name: ownerName } },
			user: visitorOf(locals),
			mayDeleteComments: may(locals.user, 'comments')
		};
	}
	const finishedId = await openLevels.successorOf(params.id);
	if (finishedId) redirect(307, resolve(`/(site)/levels/[id]`, { id: finishedId }));
	error(404, 'This level is not shown any more.');
};
