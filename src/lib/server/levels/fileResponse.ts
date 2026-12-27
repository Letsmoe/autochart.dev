import { RequestError } from '#lib/server/requestError.ts';

/** Uploaded content always goes out with a fixed type and may not be sniffed or run. */
export function fileResponse(
	content: Uint8Array | undefined,
	contentType: string,
	headers: Record<string, string>
): Response {
	if (!content) throw new RequestError(404, 'The file is missing.');
	return new Response(content as Uint8Array<ArrayBuffer>, {
		headers: {
			'Content-Type': contentType,
			'Content-Length': String(content.length),
			'Content-Security-Policy': "default-src 'none'; sandbox",
			'X-Content-Type-Options': 'nosniff',
			...headers
		}
	});
}
