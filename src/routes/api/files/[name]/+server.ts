import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { cacheHeaders } from '#lib/server/levels/fileCaching.ts';
import { fileResponse } from '#lib/server/levels/fileResponse.ts';
import { isPublishedCover, levelsPublishing } from '#lib/server/levels/publishedFiles.ts';
import { isPublishedPicture } from '#lib/server/profiles/profileRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { sabersPublishing } from '#lib/server/sabers/saberRecords.ts';
import { isContentHash } from '#lib/server/storage/blobStorage.ts';
import type { RequestHandler } from './$types';

function missing(): never {
	throw new RequestError(404, 'There is no such file.');
}

async function publishedFile(hash: string, contentType: string): Promise<Response> {
	const { storage, settings } = services();
	const content = await storage.get(hash);
	return fileResponse(content, contentType, cacheHeaders(settings.cloudflare !== undefined));
}

/** A zip fetched under this address is a download, as the mod does it. */
async function countDownloads(levelIds: string[], address: string) {
	const { levels, limits } = services();
	for (const id of levelIds) {
		if (limits.downloads.allow(`${id} ${address}`)) await levels.countDownload(id);
	}
}

async function archiveResponse(hash: string, clientAddress: string): Promise<Response> {
	const levelIds = await levelsPublishing(services().surreal, hash);
	if (levelIds.length === 0) missing();
	const response = await publishedFile(hash, 'application/zip');
	await countDownloads(levelIds, clientAddress);
	return response;
}

/** Counts as `archiveResponse` does. */
async function modelResponse(hash: string, clientAddress: string): Promise<Response> {
	const { surreal, sabers, limits } = services();
	const saberIds = await sabersPublishing(surreal, hash);
	if (saberIds.length === 0) missing();
	const response = await publishedFile(hash, 'application/octet-stream');
	for (const id of saberIds) {
		if (limits.downloads.allow(`${id} ${clientAddress}`)) await sabers.countDownload(id);
	}
	return response;
}

async function coverResponse(hash: string): Promise<Response> {
	if (!(await isPublishedCover(services().surreal, hash))) missing();
	return publishedFile(hash, 'image/jpeg');
}

async function pictureResponse(hash: string): Promise<Response> {
	if (!(await isPublishedPicture(services().surreal, hash))) missing();
	return publishedFile(hash, 'image/webp');
}

export const GET: RequestHandler = ({ params, locals }) =>
	answer(async () => {
		const [hash, extension] = params.name.split('.');
		if (!isContentHash(hash)) missing();
		if (extension === 'zip') return archiveResponse(hash, locals.clientAddress);
		if (extension === 'saber' || extension === 'shape')
			return modelResponse(hash, locals.clientAddress);
		if (extension === 'jpg') return coverResponse(hash);
		if (extension === 'webp') return pictureResponse(hash);
		return missing();
	});
