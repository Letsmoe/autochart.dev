/** Tells the server what a signed-in account did in the browser. Without an account nothing is sent. */
import { page } from '$app/state';
import type { BrowserAction } from '#lib/shared/activity.ts';

export function reportActivity(action: BrowserAction): void {
	if (page.data.user === undefined) return;
	fetch('/api/activity', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ action }),
		keepalive: true
	}).catch(() => undefined);
}
