import { error } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';
import { voteAction } from '#lib/server/challenges/challengeActions.ts';
import { viewOf } from '#lib/server/challenges/challengeViews.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const { challenges } = services();
	const challenge = await challenges.find(params.id);
	if (!challenge) error(404, 'There is no such challenge.');
	const { user } = locals;
	const view = await viewOf(challenge, user?.id || locals.clientAddress);
	if (!user) return { ...view, viewerId: '', mayVote: false, ownVote: '' };
	const ownVote = await challenges.voteOf(user.id, challenge.id);
	return { ...view, viewerId: user.id, mayVote: user.emailVerified, ownVote: ownVote || '' };
};

export const actions: Actions = { vote: voteAction };
