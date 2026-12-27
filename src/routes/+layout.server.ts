import { services } from '#lib/server/app.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => {
	const { settings, feedback } = services();
	return { posthogKey: settings.posthogKey, takesFeedback: feedback !== undefined };
};
