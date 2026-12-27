import { json } from '@sveltejs/kit';
import { answer, readForm } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { pictureUploadBytes } from '#lib/shared/profiles.ts';
import type { RequestHandler } from './$types';

/** Room for the form around the picture. */
const formBytes = 10_000;

async function uploadedPicture(request: Request): Promise<Uint8Array> {
	if (Number(request.headers.get('content-length')) > pictureUploadBytes + formBytes) {
		throw new RequestError(413, 'This picture is too large.');
	}
	const picture = (await readForm(request)).get('picture');
	if (!(picture instanceof File)) throw new RequestError(400, 'Send a picture.');
	return new Uint8Array(await picture.arrayBuffer());
}

/** Multipart with `picture`, a PNG, JPEG or WebP file. */
export const POST: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { profiles, limits } = services();
		if (!limits.pictures.allow(user.id)) {
			throw new RequestError(429, 'Too many new pictures. Try again in an hour.');
		}
		const picture = await uploadedPicture(request);
		return json({ pictureAddress: await profiles.setPicture(user.id, picture) });
	});

export const DELETE: RequestHandler = ({ locals }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		await services().profiles.removePicture(user.id);
		return json({});
	});
