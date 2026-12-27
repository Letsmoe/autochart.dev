import { error } from '@sveltejs/kit';
import { accountActivity } from '#lib/server/activity/accountActivity.ts';
import { accountFor, findAdminAccount, type AdminAccount } from '#lib/server/admin/accounts.ts';
import { adminAction, fullAdminAction, type AdminForm } from '#lib/server/admin/adminAction.ts';
import { permissionsOf, setRole } from '#lib/server/admin/team.ts';
import { services } from '#lib/server/app.ts';
import { isAdmin, may, requirePermission, type SessionUser } from '#lib/server/auth/guards.ts';
import { mayUploadInBulk, setBulkUploads } from '#lib/server/levels/bulkUploads.ts';
import { listLevelsOfOwner } from '#lib/server/levels/levelRecords.ts';
import { parsePage } from '#lib/server/moderation/reportQueue.ts';
import {
	clearBio,
	clearPicture,
	setFeaturedHidden
} from '#lib/server/profiles/profileModeration.ts';
import { badgeOf, findProfile } from '#lib/server/profiles/profileRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { listSabersOfOwner } from '#lib/server/sabers/saberRecords.ts';
import { strikesView } from '#lib/server/takedowns/strikesView.ts';
import { addDays } from '#lib/server/takedowns/time.ts';
import { formText } from '#lib/shared/formText.ts';
import type { Actions, PageServerLoad } from './$types';

async function strikesFor(viewer: SessionUser, accountId: string) {
	if (!may(viewer, 'strikes')) return undefined;
	return strikesView(accountId);
}

/** What the panel for the role starts from. Only full admins get it. */
async function roleFor(viewer: SessionUser, { id, role }: AdminAccount) {
	if (!isAdmin(viewer)) return undefined;
	return { role, permissions: await permissionsOf(services().surreal, id) };
}

/** Only full admins get to know and to decide it. */
async function bulkUploadsFor(viewer: SessionUser, accountId: string) {
	if (!isAdmin(viewer)) return undefined;
	return { allowed: await mayUploadInBulk(services().surreal, accountId) };
}

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const viewer = requirePermission(locals, 'accounts');
	const { surreal } = services();
	const account = await findAdminAccount(surreal, params.id);
	if (!account) error(404, 'There is no such account.');
	const profile = await findProfile(surreal, account.id);
	return {
		account: accountFor(viewer, account),
		team: await roleFor(viewer, account),
		profile: {
			badge: badgeOf(profile),
			bio: profile.bio,
			featuredHidden: profile.featuredHidden,
			featuredOptOut: profile.featuredOptOut
		},
		bulkUploads: await bulkUploadsFor(viewer, account.id),
		strikes: await strikesFor(viewer, account.id),
		levels: await listLevelsOfOwner(surreal, account.id, false),
		sabers: await listSabersOfOwner(surreal, account.id, 'saber'),
		shapes: await listSabersOfOwner(surreal, account.id, 'shape'),
		activity: await accountActivity(viewer, account.id, parsePage(url.searchParams))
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

function changeRole({ decision, form }: AdminForm) {
	return setRole(services().surreal, decision, {
		role: formText(form, 'role'),
		permissions: form.getAll('permission').map(String),
		confirmed: form.get('confirmed') === 'yes'
	});
}

export const actions: Actions = {
	role: fullAdminAction(changeRole),
	allowBulkUploads: fullAdminAction(({ decision }) =>
		setBulkUploads(services().surreal, decision, true)
	),
	stopBulkUploads: fullAdminAction(({ decision }) =>
		setBulkUploads(services().surreal, decision, false)
	),
	removePicture: adminAction('profiles', ({ decision }) => clearPicture(decision)),
	removeBio: adminAction('profiles', ({ decision }) => clearBio(decision)),
	hideFeatured: adminAction('profiles', ({ decision }) => setFeaturedHidden(decision, true)),
	showFeatured: adminAction('profiles', ({ decision }) => setFeaturedHidden(decision, false)),
	strike: adminAction('strikes', ({ decision }) => services().takedowns.giveStrike(decision)),
	revoke: adminAction('strikes', ({ decision }) => services().takedowns.revokeStrike(decision)),
	suspend: adminAction('suspensions', suspend),
	lift: adminAction('suspensions', ({ decision }) => services().takedowns.liftSuspension(decision))
};
