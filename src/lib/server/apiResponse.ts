import { isHttpError, json } from '@sveltejs/kit';
import { RequestError } from './requestError';

/** Turns refusals into `{ message }` with their status, as the editor expects. */
export async function answer(respond: () => Promise<Response>): Promise<Response> {
	try {
		return await respond();
	} catch (error) {
		if (error instanceof RequestError) {
			return json({ message: error.message }, { status: error.status });
		}
		if (isHttpError(error)) {
			return json({ message: error.body.message }, { status: error.status });
		}
		throw error;
	}
}

/** The fields of a JSON object; what they hold is for the caller to check. */
export async function readJson(request: Request): Promise<Record<string, unknown>> {
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		throw new RequestError(400, 'The request holds no JSON.');
	}
	if (typeof body !== 'object' || body === null) {
		throw new RequestError(400, 'The request has to be a JSON object.');
	}
	return body as Record<string, unknown>;
}

export async function readForm(request: Request): Promise<FormData> {
	try {
		return await request.formData();
	} catch {
		throw new RequestError(400, 'The upload could not be read. It may be too large.');
	}
}
