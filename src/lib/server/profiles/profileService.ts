/** What accounts change about their own profile. */
import { surql, type Surreal } from 'surrealdb';
import { queryFirst } from '#lib/server/db/client.ts';
import { levelRecord, userRecord } from '#lib/server/levels/levelRecords.ts';
import { settleReports } from '#lib/server/moderation/settleReports.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { pictureFormatOf, profilePictureOf } from '#lib/server/songs/mediaTools.ts';
import { ToolFailure } from '#lib/server/songs/runTool.ts';
import type { BlobStorage } from '#lib/server/storage/blobStorage.ts';
import { createLock } from '#lib/server/storage/lock.ts';
import { pictureUploadBytes, type ProfileChoices } from '#lib/shared/profiles.ts';
import { publicLevel, shownSaber } from './profileChoices';
import { changeProfile, findProfile, pictureAddressOf, profileRecord } from './profileRecords';

const unreadable = 'This picture could not be read. Use a PNG, JPEG or WebP file.';

async function encodePicture(upload: Uint8Array): Promise<Uint8Array> {
	if (upload.length > pictureUploadBytes) {
		throw new RequestError(413, 'This picture is too large.');
	}
	const inputFormat = pictureFormatOf(upload);
	if (!inputFormat) throw new RequestError(400, unreadable);
	try {
		return await profilePictureOf(upload, inputFormat);
	} catch (error) {
		if (error instanceof ToolFailure) throw new RequestError(400, unreadable);
		throw error;
	}
}

export class ProfileService {
	/** Equal pictures share a file, so none may be removed while another upload is storing it. */
	private readonly withFileLock = createLock();

	constructor(
		private readonly surreal: Surreal,
		private readonly storage: BlobStorage
	) {}

	/** Throws RequestError for a level or saber that others may not see. */
	async save(userId: string, choices: ProfileChoices): Promise<void> {
		const { bio, color, stage, favouriteLevelId, saber } = choices;
		const level = await publicLevel(this.surreal, favouriteLevelId);
		if (favouriteLevelId && !level) {
			throw new RequestError(400, 'Only a public level can be your favourite.');
		}
		if (saber && !(await shownSaber(this.surreal, userId, saber))) {
			throw new RequestError(400, 'This saber cannot be shown on your profile.');
		}
		await changeProfile(this.surreal, userId, {
			bio,
			color,
			stage,
			favouriteLevel: level && levelRecord(level.id),
			saberSource: saber?.source,
			saberId: saber?.id
		});
	}

	/** Answers with the new picture's address. */
	async setPicture(userId: string, upload: Uint8Array): Promise<string> {
		const picture = await encodePicture(upload);
		return this.withFileLock(async () => {
			const pictureHash = await this.storage.put(picture);
			const { pictureHash: previous } = await findProfile(this.surreal, userId);
			if (previous !== pictureHash) await this.removeFile(userId, previous);
			await changeProfile(this.surreal, userId, { pictureHash });
			return pictureAddressOf(pictureHash);
		});
	}

	/** Answers whether there was one. */
	async removePicture(userId: string): Promise<boolean> {
		return this.withFileLock(async () => {
			const { pictureHash } = await findProfile(this.surreal, userId);
			if (!pictureHash) return false;
			await this.removeFile(userId, pictureHash);
			await changeProfile(this.surreal, userId, { pictureHash: undefined });
			return true;
		});
	}

	async setFeaturedOptOut(userId: string, featuredOptOut: boolean): Promise<void> {
		await changeProfile(this.surreal, userId, { featuredOptOut });
	}

	/** For the deletion of an account. */
	async removeAllOf(userId: string): Promise<void> {
		const user = userRecord(userId);
		await this.removePicture(userId);
		await this.surreal.query(surql`DELETE ${profileRecord(userId)}`);
		await this.surreal.query(settleReports('profile', user, { outcome: 'deleted' }));
		await this.surreal.query(
			surql`UPDATE profileReport SET reporter = NONE, contactAddress = NONE WHERE reporter = ${user}`
		);
	}

	/** Keeps a file that another profile shows too. */
	private async removeFile(userId: string, pictureHash: string | undefined): Promise<void> {
		if (!pictureHash) return;
		const shared = await queryFirst(
			this.surreal,
			surql`SELECT id FROM profile WHERE pictureHash = ${pictureHash}
				AND id != ${profileRecord(userId)} LIMIT 1`
		);
		if (!shared) await this.storage.remove(pictureHash);
	}
}
