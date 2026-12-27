/** Requests of buttons to the site's own API, with refusals shown as toasts instead of new pages. */
import { showToast } from '#lib/components/ui/index.ts';

type Method = 'POST' | 'PUT' | 'DELETE';

async function messageOf(response: Response): Promise<string> {
	try {
		const { message } = (await response.json()) as { message?: string };
		if (message) return message;
	} catch {
		// An answer from something in between, such as a proxy, holds no message
	}
	return 'That did not work. Please try again.';
}

/** Tells a visitor without an account what it takes, and leads there and back again. */
export function inviteToJoin(message: string): void {
	const next = encodeURIComponent(window.location.pathname);
	showToast(message, 'info', { label: 'Sign up', href: `/sign-up?next=${next}` });
}

/** Sends JSON. Resolves to the response, or to nothing if it failed and the visitor was told. */
export function send(method: Method, path: string, body?: object): Promise<Response | undefined> {
	const init: RequestInit = { method };
	if (body) {
		init.headers = { 'content-type': 'application/json' };
		init.body = JSON.stringify(body);
	}
	return request(path, init);
}

/** Sends a file as it is, and resolves like `send`. */
export function sendFile(method: Method, path: string, file: File): Promise<Response | undefined> {
	const headers = { 'content-type': 'application/octet-stream' };
	return request(path, { method, headers, body: file });
}

async function request(path: string, init: RequestInit): Promise<Response | undefined> {
	let response: Response;
	try {
		response = await fetch(path, init);
	} catch {
		showToast('The server could not be reached.', 'error');
		return undefined;
	}
	if (response.ok) return response;
	if (response.status === 401) {
		inviteToJoin('Your session has ended. Sign in or join to go on.');
		return undefined;
	}
	showToast(await messageOf(response), 'error');
	return undefined;
}
