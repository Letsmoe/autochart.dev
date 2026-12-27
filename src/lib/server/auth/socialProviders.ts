/** Sign-in through other services. Each is offered once its keys are configured. */
import type { SocialProvider } from '#lib/shared/socialProviders.ts';
import { socialProviders } from '#lib/shared/socialProviders.ts';

export interface SocialKeys {
	clientId: string;
	clientSecret: string;
}

export type SocialSettings = Partial<Record<SocialProvider, SocialKeys>>;

export function readSocialSettings(
	environment: Record<string, string | undefined>
): SocialSettings {
	const settings: SocialSettings = {};
	for (const provider of socialProviders) {
		const prefix = provider.toUpperCase();
		const clientId = environment[`${prefix}_CLIENT_ID`];
		const clientSecret = environment[`${prefix}_CLIENT_SECRET`];
		if (clientId && clientSecret) {
			settings[provider] = { clientId, clientSecret };
		}
	}
	return settings;
}

/** An address the service has not confirmed gets the site's own confirmation mail. */
const requireEmailVerification = true;

export function socialOptions({ google, facebook, github }: SocialSettings) {
	return {
		...(google && {
			google: { ...google, requireEmailVerification, prompt: 'select_account' as const }
		}),
		...(facebook && { facebook: { ...facebook, requireEmailVerification } }),
		...(github && { github: { ...github, requireEmailVerification } })
	};
}
