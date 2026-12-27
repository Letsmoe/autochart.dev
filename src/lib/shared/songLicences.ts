/** Why the uploader of a level may share its song. */
export interface SongLicence {
	/** How the form names it. */
	choice: string;
	/** Of a public licence, as credits name it; empty for the others. */
	name: string;
	/** Of the licence's text; empty for the others. */
	address: string;
}

function publicLicence(name: string, choice: string, path: string): SongLicence {
	return { choice, name, address: `https://creativecommons.org/${path}/` };
}

/** By the id that is stored with a level. */
export const songLicences = {
	own: { choice: 'I made the song myself', name: '', address: '' },
	permission: { choice: 'I have the permission of the rights holder', name: '', address: '' },
	cc0: publicLicence('CC0', 'CC0 or public domain', 'publicdomain/zero/1.0'),
	ccBy4: publicLicence('CC BY 4.0', 'Creative Commons BY 4.0', 'licenses/by/4.0'),
	ccBy3: publicLicence('CC BY 3.0', 'Creative Commons BY 3.0', 'licenses/by/3.0'),
	ccBySa4: publicLicence('CC BY-SA 4.0', 'Creative Commons BY-SA 4.0', 'licenses/by-sa/4.0')
} satisfies Record<string, SongLicence>;

export type SongLicenceId = keyof typeof songLicences;

export const songSourceLength = 500;

export function isSongLicence(id: string): id is SongLicenceId {
	return Object.hasOwn(songLicences, id);
}

/** Songs under a public licence need a link to where they are from, for their credits. */
export function needsSource(id: string): boolean {
	return isSongLicence(id) && songLicences[id].name !== '';
}
