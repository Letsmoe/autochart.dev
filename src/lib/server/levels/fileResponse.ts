import { RequestError } from '#lib/server/requestError.ts';

/** Uploaded content always goes out with a fixed type and may not be sniffed or run. */
export function fileHeaders(
	contentType: string,
	bytes: number,
	headers: Record<string, string>
): Record<string, string> {
	return {
		'Content-Type': contentType,
		'Content-Length': String(bytes),
		'Content-Security-Policy': "default-src 'none'; sandbox",
		'X-Content-Type-Options': 'nosniff',
		...headers
	};
}

export function fileResponse(
	content: Uint8Array | undefined,
	contentType: string,
	headers: Record<string, string>
): Response {
	if (!content) throw new RequestError(404, 'The file is missing.');
	return new Response(content as Uint8Array<ArrayBuffer>, {
		headers: fileHeaders(contentType, content.length, headers)
	});
}
