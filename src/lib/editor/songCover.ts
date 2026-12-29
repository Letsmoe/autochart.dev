/** The picture inside a song file, as music players show it. */

/** Undefined if the file has none, or is none that can be read. */
export async function coverOfSong(song: Blob): Promise<File | undefined> {
	const { ALL_FORMATS, BlobSource, Input } = await import('mediabunny');
	const input = new Input({ source: new BlobSource(song), formats: ALL_FORMATS });
	try {
		const { images = [] } = await input.getMetadataTags();
		const picture = images.find(({ kind }) => kind === 'coverFront') || images[0];
		if (picture === undefined) return undefined;
		return new File([picture.data as BlobPart], 'cover', { type: picture.mimeType });
	} catch (failure) {
		console.warn('The song file could not be searched for a cover', failure);
		return undefined;
	} finally {
		input.dispose();
	}
}
