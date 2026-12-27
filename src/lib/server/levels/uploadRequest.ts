import { services } from '#lib/server/app.ts';
import { readForm } from '#lib/server/apiResponse.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { mayUploadInBulk } from './bulkUploads';

export function assertUploadsEnabled(): void {
	if (services().settings.uploadsEnabled) return;
	throw new RequestError(503, 'Uploads are switched off on this site for now.');
}

async function assertBelowUploadLimit(userId: string): Promise<void> {
	const { surreal, limits } = services();
	if (await mayUploadInBulk(surreal, userId)) return;
	if (limits.uploads.allow(userId)) return;
	throw new RequestError(429, 'Too many uploads. Try again in an hour.');
}

/** Checks who is uploading before the body is read. */
export async function readUpload(locals: App.Locals, request: Request) {
	const user = requireConfirmedUser(locals);
	assertUploadsEnabled();
	await assertBelowUploadLimit(user.id);
	const form = await readForm(request);
	return { user, form };
}
