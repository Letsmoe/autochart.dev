import { json } from '@sveltejs/kit';
import { answer, readForm } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { listStagesOf } from '#lib/server/stages/stageRecords.ts';
import { formText } from '#lib/shared/formText.ts';
import { stageLimits } from '#lib/shared/stages.ts';
import type { RequestHandler } from './$types';

/** Room for the form around the stage and its picture. */
const formBytes = 10_000;

/** The visitor's own stages; visitors without an account have none. */
export const GET: RequestHandler = ({ locals }) =>
	answer(async () => {
		if (!locals.user) return json({ signedIn: false, stages: [] });
		const stages = await listStagesOf(services().surreal, locals.user.id);
		return json({ signedIn: true, stages });
	});

async function uploadedStage(request: Request) {
	const { pictureUploadBytes, contentBytes } = stageLimits;
	const mostBytes = pictureUploadBytes + contentBytes + formBytes;
	if (Number(request.headers.get('content-length')) > mostBytes) {
		throw new RequestError(413, 'This stage is too large to save.');
	}
	const form = await readForm(request);
	const picture = form.get('picture');
	if (!(picture instanceof File)) throw new RequestError(400, 'Send a picture.');
	return {
		name: formText(form, 'name'),
		isPublic: formText(form, 'isPublic') === 'true',
		content: formText(form, 'content'),
		picture: new Uint8Array(await picture.arrayBuffer())
	};
}

/** Multipart with `name`, `isPublic`, `content` and `picture`. */
export const POST: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { stages, limits } = services();
		if (!limits.stages.allow(user.id)) {
			throw new RequestError(429, 'Too many stages at once. Try again in an hour.');
		}
		const stage = await uploadedStage(request);
		return json({ stage: await stages.create(user, stage) }, { status: 201 });
	});
