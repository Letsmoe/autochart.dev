/** What a clip may say about its song, as the server hands it out for songs that allow clips. */
export interface ClipRights {
	title: string;
	artist: string;
	/** Empty without a public licence. */
	licenceName: string;
	licenceAddress: string;
	/** Where the song is from. */
	source: string;
	needsAttribution: boolean;
	/** The clip has to be shared under the song's licence. */
	isShareAlike: boolean;
	mapper: string;
}

/** The line that stands in the picture. */
export function creditLine({ title, artist, licenceName }: ClipRights): string {
	return [title, artist, licenceName].filter((part) => part !== '').join(' · ');
}

/** To post along with the clip. */
export function creditText(rights: ClipRights, levelAddress: string): string {
	const { title, artist, licenceName, licenceAddress, source, mapper } = rights;
	const lines = [
		`“${title}” by ${artist}, licensed under ${licenceName} (${licenceAddress})`,
		`Source: ${source}`,
		'The song is cut and mixed with game sounds.'
	];
	if (rights.isShareAlike) {
		lines.push(`This video is shared under ${licenceName}.`);
	}
	lines.push(`Level by ${mapper}: ${levelAddress}`);
	return lines.join('\n');
}
