/** For the routes of the mod that also work without a linked headset. */
import { services } from '#lib/server/app.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { requireHeadset } from './headsetRequest';

/** The account of the headset that asks, or nothing for a mod without one. */
export async function viewerOfRequest(
	locals: App.Locals,
	request: Request
): Promise<string | undefined> {
	if (request.headers.has('authorization')) {
		const owner = await requireHeadset(locals, request);
		return owner.id;
	}
	if (!services().limits.modApi.allow(locals.clientAddress)) {
		throw new RequestError(429, 'Too many requests.');
	}
	return undefined;
}
