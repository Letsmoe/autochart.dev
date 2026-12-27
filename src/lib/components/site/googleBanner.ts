/**
 * Google's banner for signing in with one click ("One Tap"). Its script tells Google about the visit, so it
 * only loads in browsers in which somebody has chosen "Continue with Google" on this site before.
 */
import { authClient } from './authClient';

interface GoogleIdentity {
	initialize(options: {
		client_id: string;
		callback: (response: { credential: string }) => void;
		cancel_on_tap_outside: boolean;
		itp_support: boolean;
	}): void;
	prompt(): void;
	cancel(): void;
}

const scriptUrl = 'https://accounts.google.com/gsi/client';
const rememberedKey = 'signs-in-with-google';

function googleIdentity(): GoogleIdentity | undefined {
	const { google } = window as unknown as { google?: { accounts: { id: GoogleIdentity } } };
	return google?.accounts.id;
}

export function rememberGoogle(): void {
	localStorage.setItem(rememberedKey, 'yes');
}

function loadScript(): Promise<void> {
	if (googleIdentity()) return Promise.resolve();
	return new Promise((resolve, reject) => {
		const script = document.createElement('script');
		script.src = scriptUrl;
		script.onload = () => resolve();
		script.onerror = () => reject(new Error('The script of Google did not load'));
		document.head.append(script);
	});
}

async function signIn(idToken: string, onSignedIn: () => void): Promise<void> {
	const { error } = await authClient.$fetch('/one-tap/callback', {
		method: 'POST',
		body: { idToken }
	});
	if (!error) {
		onSignedIn();
		return;
	}
	// Such as after the account was deleted: the banner only signs in, it does not create accounts
	localStorage.removeItem(rememberedKey);
	console.warn('Google’s banner could not sign in', error);
}

/** Shows the banner where it is wanted. Returns what takes it away again. */
export function offerGoogleBanner(clientId: string, onSignedIn: () => void): () => void {
	if (localStorage.getItem(rememberedKey) === null) return () => {};
	let removed = false;
	function show(): void {
		if (removed) return;
		const identity = googleIdentity();
		identity?.initialize({
			client_id: clientId,
			callback: ({ credential }) => void signIn(credential, onSignedIn),
			cancel_on_tap_outside: false,
			itp_support: true
		});
		identity?.prompt();
	}
	loadScript().then(show, (error: unknown) => console.warn(error));
	return () => {
		removed = true;
		googleIdentity()?.cancel();
	};
}
