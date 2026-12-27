import type { SessionUser } from '#lib/server/auth/guards.ts';

// See https://svelte.dev/docs/kit/types#app.d.ts
declare global {
	namespace App {
		interface Locals {
			user?: SessionUser;
			clientAddress: string;
		}

		/** From the root layout, so every page has it. */
		interface PageData {
			posthogKey?: string;
			takesFeedback?: boolean;
		}
	}
}

export {};
