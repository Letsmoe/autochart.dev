import { services } from '#lib/server/app.ts';
import { visitorOf } from '#lib/server/visitor.ts';
import { socialProviders } from '#lib/shared/socialProviders.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => {
	const { turnstile, social, donationUrl } = services().settings;
	const signInProviders = socialProviders.filter((provider) => social[provider] !== undefined);
	return {
		user: visitorOf(locals),
		turnstileSiteKey: turnstile?.siteKey,
		signInProviders,
		googleClientId: social.google?.clientId,
		donationUrl
	};
};
