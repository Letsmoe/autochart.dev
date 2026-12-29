import { services } from '#lib/server/app.ts';
import { readBadge } from '#lib/server/profiles/profileRecords.ts';
import { visitorOf } from '#lib/server/visitor.ts';
import { emptyBadge } from '#lib/shared/profiles.ts';
import { socialProviders } from '#lib/shared/socialProviders.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	const { surreal, settings, notifications } = services();
	const { turnstile, social, donationUrl } = settings;
	const signInProviders = socialProviders.filter((provider) => social[provider] !== undefined);
	const user = visitorOf(locals);
	let userBadge = emptyBadge;
	let unreadCount = 0;
	if (user) {
		userBadge = await readBadge(surreal, user.id);
		unreadCount = await notifications.unreadCount(user.id);
	}
	return {
		user,
		userBadge,
		unreadCount,
		turnstileSiteKey: turnstile?.siteKey,
		signInProviders,
		googleClientId: social.google?.clientId,
		donationUrl
	};
};
