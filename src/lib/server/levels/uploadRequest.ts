import { services } from '#lib/server/app.ts';
import { readForm } from '#lib/server/apiResponse.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';

/** Checks who is uploading before the body is read. */
export async function readUpload(locals: App.Locals, request: Request) {
	const user = requireConfirmedUser(locals);
	if (!services().settings.uploadsEnabled) {
		throw new RequestError(503, 'Uploads are switched off on this site for now.');
	}
	if (!services().limits.uploads.allow(user.id)) {
		throw new RequestError(429, 'Too many uploads. Try again in an hour.');
	}
	const form = await readForm(request);
	return { user, form };
}
