import { error } from '@sveltejs/kit';
import { findAdminAccount } from '#lib/server/admin/accounts.ts';
import { adminAction, type AdminForm } from '#lib/server/admin/adminAction.ts';
import { services } from '#lib/server/app.ts';
import { requireAdmin } from '#lib/server/auth/guards.ts';
import { listLevelsOfOwner } from '#lib/server/levels/levelRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { listSabersOfOwner } from '#lib/server/sabers/saberRecords.ts';
import { strikesView } from '#lib/server/takedowns/strikesView.ts';
import { addDays } from '#lib/server/takedowns/time.ts';
import { formText } from '#lib/shared/formText.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	requireAdmin(locals);
	const { surreal } = services();
	const account = await findAdminAccount(surreal, params.id);
	if (!account) error(404, 'There is no such account.');
	return {
		account,
		strikes: await strikesView(account.id),
		levels: await listLevelsOfOwner(surreal, account.id, false),
		sabers: await listSabersOfOwner(surreal, account.id, 'saber'),
		shapes: await listSabersOfOwner(surreal, account.id, 'shape')
	};
};

/** `days` is empty for a suspension without an end. */
function suspend({ decision, form }: AdminForm) {
	const days = Number(formText(form, 'days'));
	if (!Number.isInteger(days) || days < 0 || days > 3650) {
		throw new RequestError(400, 'Choose how long the suspension lasts.');
	}
	let until: Date | undefined;
	if (days > 0) until = addDays(new Date(), days);
	return services().takedowns.suspend(decision, until);
}

export const actions: Actions = {
	strike: adminAction(({ decision }) => services().takedowns.giveStrike(decision)),
	revoke: adminAction(({ decision }) => services().takedowns.revokeStrike(decision)),
	suspend: adminAction(suspend),
	lift: adminAction(({ decision }) => services().takedowns.liftSuspension(decision))
};
