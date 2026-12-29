/** What can be asked of the server about who edits a level. */
import { sharingPath, type SharingDetails } from '#lib/shared/liveEditing.ts';
import { progressPath } from '#lib/shared/levelsInProgress.ts';
import type { Audience } from '#lib/shared/openLevels.ts';
import { messageOf } from './progressSong';

/** Then the level is opened as if nobody else edited it. */
const longestMilliseconds = 6000;

/** Undefined if the account has no such level or cannot be asked. */
export async function loadSharing(id: string): Promise<SharingDetails | undefined> {
	try {
		const signal = AbortSignal.timeout(longestMilliseconds);
		const response = await fetch(sharingPath(id), { signal });
		if (response.ok) return (await response.json()) as SharingDetails;
	} catch (failure) {
		console.warn('It is not known who edits the level', failure);
	}
	return undefined;
}

export async function request(address: string, method: string, body?: object): Promise<Response> {
	const response = await fetch(address, {
		method,
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body)
	});
	if (!response.ok) throw new Error(await messageOf(response));
	return response;
}

export async function addPerson(id: string, userId: string): Promise<void> {
	await request(`${sharingPath(id)}/people/${encodeURIComponent(userId)}`, 'PUT');
}

export async function removePerson(id: string, userId: string): Promise<void> {
	await request(`${sharingPath(id)}/people/${encodeURIComponent(userId)}`, 'DELETE');
}

export async function makeInviteLink(id: string): Promise<void> {
	await request(`${sharingPath(id)}/link`, 'POST');
}

export async function revokeInviteLink(id: string): Promise<void> {
	await request(`${sharingPath(id)}/link`, 'DELETE');
}

function viewingPath(id: string): string {
	return `${progressPath}/${encodeURIComponent(id)}/viewing`;
}

/** Shows the level to others for the first time, or after it was closed. `form` states the rights to its song. */
export async function openToViewers(id: string, form: FormData): Promise<void> {
	const response = await fetch(viewingPath(id), { method: 'POST', body: form });
	if (!response.ok) throw new Error(await messageOf(response));
}

export async function setAudience(id: string, audience: Audience): Promise<void> {
	await request(viewingPath(id), 'PATCH', { audience });
}

export async function setCredited(id: string, isCredited: boolean): Promise<void> {
	await request(sharingPath(id), 'PATCH', { isCredited });
}

export async function stopSharing(id: string): Promise<void> {
	await request(sharingPath(id), 'DELETE');
}

/** Resolves to the id of the level. */
export async function acceptInvitation(token: string): Promise<string> {
	const response = await request(`/api/invitations/${encodeURIComponent(token)}`, 'POST');
	const { id } = (await response.json()) as { id: string };
	return id;
}
