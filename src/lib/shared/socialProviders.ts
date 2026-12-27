/** The services an account can sign in with, and their names as shown. */
export const socialProviders = ['google', 'facebook', 'github'] as const;

export type SocialProvider = (typeof socialProviders)[number];

export const socialNames: Record<SocialProvider, string> = {
	google: 'Google',
	facebook: 'Facebook',
	github: 'GitHub'
};
