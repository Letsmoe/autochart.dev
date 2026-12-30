import type { AdminForm } from '#lib/server/admin/adminAction.ts';
import { services } from '#lib/server/app.ts';
import { parsePage } from '#lib/server/moderation/reportQueue.ts';
import { sendModeratorMessage } from '#lib/server/rankings/moderatorMessage.ts';
import { rankingAction } from '#lib/server/rankings/rankingAction.ts';
import { requireRankingModerator } from '#lib/server/rankings/rankingGuards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { formText } from '#lib/shared/formText.ts';
import { verificationKinds, verificationStates } from '#lib/shared/rankings/rankingRules.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireRankingModerator(locals);
	const { rankings } = services();
	const kind = verificationKinds.find((known) => known === url.searchParams.get('kind'));
	const state =
		verificationStates.find((known) => known === url.searchParams.get('state')) || 'waiting';
	const page = parsePage(url.searchParams);
	return {
		kind,
		state,
		...(await rankings.listVerification({ kind, state, page })),
		excluded: await rankings.listExcluded()
	};
};

/** Nothing is sent when the decision itself was refused. */
async function decide(request: AdminForm): Promise<void> {
	const { decision, form } = request;
	const seenState = verificationStates.find((known) => known === formText(form, 'seenState'));
	const state = verificationStates.find((known) => known === formText(form, 'state'));
	if (seenState === undefined || state === undefined || state === 'waiting') {
		throw new RequestError(400, 'Choose what to decide.');
	}
	await services().rankings.decide(decision, seenState, state);
	await sendModeratorMessage(services(), request);
}

async function undo(request: AdminForm): Promise<void> {
	await services().rankings.undo(request.decision);
	await sendModeratorMessage(services(), request);
}

async function sendMessage(request: AdminForm): Promise<void> {
	if (formText(request.form, 'message').trim() === '') {
		throw new RequestError(400, 'Write a message first.');
	}
	await sendModeratorMessage(services(), request);
}

export const actions: Actions = {
	decide: rankingAction(decide),
	undo: rankingAction(undo),
	message: rankingAction(sendMessage),
	exclude: rankingAction(({ decision }) => services().rankings.changeExclusion(decision, true)),
	readmit: rankingAction(({ decision }) => services().rankings.changeExclusion(decision, false))
};
