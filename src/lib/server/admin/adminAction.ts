import type { RequestEvent } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/auth/guards.ts';
import { handled } from '#lib/server/formAction.ts';
import type { Decision } from '#lib/server/moderation/moderation.ts';
import { formText } from '#lib/shared/formText.ts';

export interface AdminForm {
	/** From the fields `targetId` and `note`. */
	decision: Decision;
	form: FormData;
}

/** A form action for admins only. Its page gets `message` for a refusal, else what `act` returns. */
export function adminAction<Result>(act: (request: AdminForm) => Promise<Result>) {
	return async ({ locals, request }: RequestEvent) => {
		const admin = requireAdmin(locals);
		const form = await request.formData();
		const decision = {
			admin,
			targetId: formText(form, 'targetId'),
			note: formText(form, 'note').trim()
		};
		return handled(async () => ({ result: await act({ decision, form }) }));
	};
}
