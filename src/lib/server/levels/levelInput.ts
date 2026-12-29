/** Reads and validates the form that publishes or changes a level. Invalid input throws `RequestError`. */
import { RequestError } from '#lib/server/requestError.ts';
import { levelLimits, visibilities, type Visibility } from '#lib/shared/catalogue.ts';
import {
	isSongLicence,
	needsSource,
	songSourceLength,
	type SongLicenceId
} from '#lib/shared/songLicences.ts';

/** Why the song may be shared, and where it is from. */
export interface SongRights {
	songLicence: SongLicenceId;
	/** A web address; may be empty for a song without a public licence. */
	songSource: string;
}

export interface LevelDetails extends SongRights {
	title: string;
	description: string;
	tags: string[];
	visibility: Visibility;
	/** Whether others may remix it. Without it, a stored choice stays. */
	remixAllowed?: boolean;
}

function text(form: FormData, name: string): string {
	const value = form.get(name);
	if (typeof value !== 'string') return '';
	return value.trim();
}

function parseTitle(form: FormData): string {
	const title = text(form, 'title');
	if (!title || title.length > levelLimits.titleLength) {
		throw new RequestError(400, `The title needs 1 to ${levelLimits.titleLength} characters.`);
	}
	return title;
}

function parseDescription(form: FormData): string {
	const description = text(form, 'description').replaceAll('\r\n', '\n');
	if (description.length > levelLimits.descriptionLength) {
		throw new RequestError(
			400,
			`The description may have ${levelLimits.descriptionLength} characters.`
		);
	}
	return description;
}

export function normalizeTag(tag: string): string {
	return tag.trim().toLowerCase().replaceAll(/\s+/g, ' ');
}

/** Accepts repeated fields as well as comma separated lists. */
function parseTags(form: FormData): string[] {
	const entries = form
		.getAll('tags')
		.filter((value) => typeof value === 'string')
		.flatMap((value) => value.split(','))
		.map(normalizeTag)
		.filter(Boolean);
	const tags = [...new Set(entries)];
	const tooLong = tags.some((tag) => tag.length > levelLimits.tagLength);
	if (tags.length > levelLimits.tagCount || tooLong) {
		throw new RequestError(
			400,
			`Up to ${levelLimits.tagCount} tags of ${levelLimits.tagLength} characters each.`
		);
	}
	return tags;
}

function parseVisibility(form: FormData): Visibility {
	const visibility = text(form, 'visibility') as Visibility;
	if (!visibilities.includes(visibility)) {
		throw new RequestError(400, 'Choose draft, unlisted or public.');
	}
	return visibility;
}

/** The forms send `no` besides the checkbox, so that an unticked one is told from a missing one. */
function parseRemixAllowed(form: FormData): boolean {
	return form.getAll('remixAllowed').includes('yes');
}

function isWebAddress(address: string): boolean {
	return /^https?:\/\//i.test(address) && URL.canParse(address);
}

export function parseSongRights(form: FormData): SongRights {
	const songLicence = text(form, 'songLicence');
	const songSource = text(form, 'songSource');
	if (!isSongLicence(songLicence)) {
		throw new RequestError(400, 'Say why you may share the song.');
	}
	if (!songSource && needsSource(songLicence)) {
		throw new RequestError(400, 'A song under this licence needs a link to where it is from.');
	}
	if (songSource && (songSource.length > songSourceLength || !isWebAddress(songSource))) {
		throw new RequestError(400, 'The link to the song has to be a web address.');
	}
	return { songLicence, songSource };
}

/** With `current`, a field that the form leaves out keeps its value. */
export function parseLevelDetails(form: FormData, current?: LevelDetails): LevelDetails {
	if (!current) {
		return {
			title: parseTitle(form),
			description: parseDescription(form),
			tags: parseTags(form),
			visibility: parseVisibility(form),
			remixAllowed: parseRemixAllowed(form),
			...parseSongRights(form)
		};
	}
	const details = { ...current };
	if (form.has('songLicence')) Object.assign(details, parseSongRights(form));
	if (form.has('title')) details.title = parseTitle(form);
	if (form.has('description')) details.description = parseDescription(form);
	if (form.has('tags')) details.tags = parseTags(form);
	if (form.has('visibility')) details.visibility = parseVisibility(form);
	if (form.has('remixAllowed')) details.remixAllowed = parseRemixAllowed(form);
	return details;
}

export function assertMayShare(form: FormData): void {
	if (form.get('mayShare') === 'yes') return;
	throw new RequestError(400, 'Confirm that you may share this song and these charts.');
}

/** The uploaded zip. The uploader has to state that they may share the song and the charts in it. */
export async function readLevelUpload(form: FormData): Promise<Uint8Array> {
	assertMayShare(form);
	const archive = form.get('archive');
	if (!(archive instanceof File) || archive.size === 0) {
		throw new RequestError(400, 'Attach the level as a zip file.');
	}
	if (archive.size > levelLimits.archiveBytes) {
		const megabytes = levelLimits.archiveBytes / 1_000_000;
		throw new RequestError(413, `A level may be up to ${megabytes} MB.`);
	}
	return new Uint8Array(await archive.arrayBuffer());
}
