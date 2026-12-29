/** A version as the editor sends it. */
import { RequestError } from '#lib/server/requestError.ts';
import { versionLimits, versionReasons, type VersionReason } from '#lib/shared/versions.ts';
import type { VersionRequest } from './progressVersions';

async function contentOf(form: FormData): Promise<Uint8Array> {
	const file = form.get('content');
	if (!(file instanceof File) || file.size === 0) {
		throw new RequestError(400, 'Attach the level as a zip file.');
	}
	if (file.size > versionLimits.contentBytes) {
		throw new RequestError(413, 'The level is too large to keep a version of.');
	}
	return new Uint8Array(await file.arrayBuffer());
}

/** Never later than now. */
function momentOf(value: FormDataEntryValue | null): Date {
	const milliseconds = Number(value);
	if (!(milliseconds > 0)) return new Date();
	return new Date(Math.min(milliseconds, Date.now()));
}

function nameOf(value: FormDataEntryValue | null): string {
	if (typeof value !== 'string') return '';
	return value.trim();
}

export async function readVersionRequest(form: FormData): Promise<VersionRequest> {
	const reason = form.get('reason') as VersionReason;
	if (!versionReasons.includes(reason)) {
		throw new RequestError(400, 'That is no reason for a version.');
	}
	const name = nameOf(form.get('name'));
	if (name.length > versionLimits.nameLength) {
		throw new RequestError(400, `A name has up to ${versionLimits.nameLength} characters.`);
	}
	if ((reason === 'named') !== (name !== '')) {
		throw new RequestError(400, 'Only a named version has a name.');
	}
	const content = await contentOf(form);
	return { name, reason, content, createdAt: momentOf(form.get('createdAt')) };
}
