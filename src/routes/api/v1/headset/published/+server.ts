import { json } from '@sveltejs/kit';
import { answer, readForm } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireHeadset } from '#lib/server/headsets/headsetRequest.ts';
import { mayUploadInBulk } from '#lib/server/levels/bulkUploads.ts';
import { parseLevelDetails, readLevelUpload } from '#lib/server/levels/levelInput.ts';
import { assertUploadsEnabled } from '#lib/server/levels/uploadRequest.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

/** Publishes a level, for scripts of accounts that may upload in bulk. The form is that of `/api/levels`. */
export const POST: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const owner = await requireHeadset(locals, request);
		assertUploadsEnabled();
		const { surreal, levels, activity } = services();
		if (!(await mayUploadInBulk(surreal, owner.id))) {
			throw new RequestError(403, 'This account may not publish through the API.');
		}
		const form = await readForm(request);
		const details = parseLevelDetails(form);
		const id = await levels.publish(owner, details, await readLevelUpload(form));
		activity.record(owner.id, 'levelPublished', { kind: 'level', id });
		return json({ id }, { status: 201 });
	});
