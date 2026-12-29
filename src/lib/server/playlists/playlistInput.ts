import { RequestError } from '#lib/server/requestError.ts';
import {
	playlistLimits,
	playlistVisibilities,
	type PlaylistVisibility
} from '#lib/shared/playlists.ts';

export interface PlaylistDetails {
	title: string;
	description: string;
	visibility: PlaylistVisibility;
}

/** Counted like the database does, where an emoji is one character. */
function lengthOf(text: string): number {
	return [...text].length;
}

function parseTitle(value: unknown): string {
	if (typeof value !== 'string' || value.trim() === '') {
		throw new RequestError(400, 'Give it a title.');
	}
	const title = value.trim().replace(/\s+/g, ' ');
	if (lengthOf(title) > playlistLimits.titleLength) {
		throw new RequestError(400, `A title may have ${playlistLimits.titleLength} characters.`);
	}
	return title;
}

function parseDescription(value: unknown): string {
	if (value === undefined) return '';
	if (typeof value !== 'string') throw new RequestError(400, 'The description has to be text.');
	const description = value.trim();
	if (lengthOf(description) > playlistLimits.descriptionLength) {
		const length = playlistLimits.descriptionLength;
		throw new RequestError(400, `A description may have ${length} characters.`);
	}
	return description;
}

function parseVisibility(value: unknown): PlaylistVisibility {
	if (value === undefined) return 'private';
	const visibility = playlistVisibilities.find((known) => known === value);
	if (!visibility) throw new RequestError(400, 'Choose who can see it.');
	return visibility;
}

export function parsePlaylistDetails(fields: Record<string, unknown>): PlaylistDetails {
	return {
		title: parseTitle(fields.title),
		description: parseDescription(fields.description),
		visibility: parseVisibility(fields.visibility)
	};
}
