import type { RequestEvent } from '@sveltejs/kit';
import { requireAdmin, requirePermission, type SessionUser } from '#lib/server/auth/guards.ts';
import { handled } from '#lib/server/formAction.ts';
import type { Decision } from '#lib/server/moderation/moderation.ts';
import { formText } from '#lib/shared/formText.ts';
import type { Permission } from '#lib/shared/permissions.ts';

export interface AdminForm {
	/** From the fields `targetId` and `note`. */
	decision: Decision;
	form: FormData;
}

type Act<Result> = (request: AdminForm) => Promise<Result>;

function guardedAction<Result>(guard: (locals: App.Locals) => SessionUser, act: Act<Result>) {
	return async ({ locals, request }: RequestEvent) => {
		const admin = guard(locals);
		const form = await request.formData();
		const decision = {
			admin,
			targetId: formText(form, 'targetId'),
			note: formText(form, 'note').trim()
		};
		return handled(async () => ({ result: await act({ decision, form }) }));
	};
}

/** A form action for those with a right. Its page gets `message` for a refusal, else what `act` returns. */
export function adminAction<Result>(permission: Permission, act: Act<Result>) {
	return guardedAction((locals) => requirePermission(locals, permission), act);
}

/** Like `adminAction`, for full admins only. */
export function fullAdminAction<Result>(act: Act<Result>) {
	return guardedAction(requireAdmin, act);
}
