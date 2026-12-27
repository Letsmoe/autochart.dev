/** What the routes for linked headsets share. */
import { services } from '#lib/server/app.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { HeadsetOwner } from './headsets';

export function headsetToken(request: Request): string {
	const [, token] = request.headers.get('authorization')?.match(/^Bearer ([0-9a-f]{64})$/) || [];
	if (!token) throw new RequestError(401, 'Link this headset to an account first.');
	return token;
}

/** The account a headset is linked to. */
export async function requireHeadset(locals: App.Locals, request: Request): Promise<HeadsetOwner> {
	const { limits, headsets } = services();
	if (!limits.modApi.allow(locals.clientAddress)) {
		throw new RequestError(429, 'Too many requests.');
	}
	return headsets.ownerOf(headsetToken(request));
}

/** The body is the song's file, its name is in the address. */
export async function addHeadsetSong(
	ownerId: string,
	request: Request,
	url: URL
): Promise<Response> {
	const { limits, headsetSongs, activity } = services();
	if (!limits.headsetSongs.allow(ownerId)) {
		throw new RequestError(429, 'Too many songs in a short time. Try again in an hour.');
	}
	const song = new Uint8Array(await request.arrayBuffer());
	const id = await headsetSongs.add(ownerId, url.searchParams.get('name') || '', song);
	activity.recordHourly(ownerId, 'songsSynced');
	return Response.json({ id }, { status: 201 });
}
