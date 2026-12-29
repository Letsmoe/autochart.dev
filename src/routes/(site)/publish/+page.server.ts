import { services } from '#lib/server/app.ts';
import { requirePageUser } from '#lib/server/auth/guards.ts';
import { loadOwnLevel } from '#lib/server/levels/levelPage.ts';
import type { PageServerLoad } from './$types';

/** The challenge a new level can be entered in, while its mapping runs. */
async function challengeToEnter(): Promise<{ id: string; title: string } | undefined> {
	const { challenges } = services();
	const current = await challenges.current();
	if (!current || challenges.phaseOf(current) !== 'mapping') return undefined;
	return { id: current.id, title: current.title };
}

/**
 * `?draft=` publishes a level in progress, with `&shared` if several people edit it. `?level=` gives an own
 * level a new version.
 */
export const load: PageServerLoad = async ({ locals, url }) => {
	const user = requirePageUser(locals, url);
	return {
		challenge: await challengeToEnter(),
		progressId: url.searchParams.get('draft') || '',
		isShared: url.searchParams.has('shared'),
		published: await loadOwnLevel(user, url.searchParams.get('level') || '')
	};
};
