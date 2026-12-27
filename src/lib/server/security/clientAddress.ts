import { isIP } from 'node:net';

/** Set by the server on every request; whatever a visitor sends under this name is replaced. */
export const clientAddressHeader = 'x-autochart-client-address';

export function resolveClientAddress(
	headers: Headers,
	socketAddress: () => string,
	trustCloudflare: boolean
): string {
	const forwarded = headers.get('cf-connecting-ip');
	if (trustCloudflare && forwarded && isIP(forwarded)) return forwarded;
	return socketAddress();
}

export function withClientAddress(request: Request, address: string): Request {
	const copy = new Request(request);
	copy.headers.set(clientAddressHeader, address);
	return copy;
}
