/** Form actions of the verification page, for those who may look after the rankings. */
import type { RequestEvent } from '@sveltejs/kit';
import type { AdminForm } from '#lib/server/admin/adminAction.ts';
import { handled } from '#lib/server/formAction.ts';
import { formText } from '#lib/shared/formText.ts';
import { requireRankingModerator } from './rankingGuards';

/** The page gets `message` for a refusal. */
export function rankingAction(act: (request: AdminForm) => Promise<void>) {
	return async ({ locals, request }: RequestEvent) => {
		const admin = requireRankingModerator(locals);
		const form = await request.formData();
		const decision = {
			admin,
			targetId: formText(form, 'targetId'),
			note: formText(form, 'note').trim()
		};
		return handled(async () => {
			await act({ decision, form });
			return { done: true };
		});
	};
}
