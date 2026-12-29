import { fullAdminAction, type AdminForm } from '#lib/server/admin/adminAction.ts';
import { services } from '#lib/server/app.ts';
import { requireAdmin } from '#lib/server/auth/guards.ts';
import { parseChallengeInput } from '#lib/server/challenges/challengeAdmin.ts';
import { listChallenges } from '#lib/server/challenges/challengeRecords.ts';
import { summaryOf } from '#lib/server/challenges/challengeViews.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireAdmin(locals);
	const challenges = await listChallenges(services().surreal);
	return { challenges: challenges.map(summaryOf) };
};

async function create({ decision, form }: AdminForm) {
	const file = form.get('song');
	if (!(file instanceof File) || file.size === 0) {
		throw new RequestError(400, 'Choose a song file.');
	}
	const song = new Uint8Array(await file.arrayBuffer());
	await services().challengeAdmin.create(decision, parseChallengeInput(form), song);
}

async function remove({ decision }: AdminForm) {
	await services().challengeAdmin.remove(decision);
}

export const actions: Actions = {
	create: fullAdminAction(create),
	remove: fullAdminAction(remove)
};
