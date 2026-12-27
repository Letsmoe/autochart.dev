import type { TurnstileSettings } from '#lib/server/settings.ts';

const verifyUrl = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** Always passes when no keys are configured. */
export async function passesTurnstile(
	settings: TurnstileSettings | undefined,
	token: FormDataEntryValue | null,
	clientAddress: string
): Promise<boolean> {
	if (!settings) return true;
	if (typeof token !== 'string' || !token) return false;
	const response = await fetch(verifyUrl, {
		method: 'POST',
		body: new URLSearchParams({
			secret: settings.secretKey,
			response: token,
			remoteip: clientAddress
		})
	});
	const result = (await response.json()) as { success: boolean };
	return result.success;
}
