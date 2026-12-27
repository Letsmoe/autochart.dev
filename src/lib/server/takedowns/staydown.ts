import { surql, type Surreal } from 'surrealdb';
import { queryFirst } from '#lib/server/db/client.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { songRecord } from '#lib/server/songs/songLibrary.ts';
import { blockedSongMessage, blockedSongStatus } from '#lib/shared/blockedSongs.ts';
import type { Clock } from './time';
import { standingStatuses } from './types';

/** Refuses songs, sabers and shapes that a notice stands against or that a moderator blocked or removed. */
export class Staydown {
	constructor(
		private readonly surreal: Surreal,
		private readonly clock: Clock
	) {}

	/** `songHashes` are all known files with the recording that is about to be uploaded. */
	async assertAllowed(userId: string, songHashes: string[]): Promise<void> {
		const noticeId = await this.standingNotice(songHashes);
		if (noticeId === undefined && !(await this.isBlocked(songHashes))) return;
		await this.logRefusal(userId, noticeId || '');
		throw new RequestError(blockedSongStatus, blockedSongMessage);
	}

	/** The same question without an upload, so nothing is logged. */
	async isRefused(songHashes: string[]): Promise<boolean> {
		if (await this.isBlocked(songHashes)) return true;
		return (await this.standingNotice(songHashes)) !== undefined;
	}

	/** `modelHash` is that of the saber or shape that is about to be published. */
	async assertModelAllowed(userId: string, modelHash: string): Promise<void> {
		const notice = await queryFirst<{ id: string }>(
			this.surreal,
			surql`SELECT record::id(id) AS id FROM takedownNotice
				WHERE status IN ${standingStatuses} AND modelHash = ${modelHash} LIMIT 1`
		);
		const removed = await queryFirst(
			this.surreal,
			surql`SELECT id FROM saber
				WHERE modelHash = ${modelHash} AND moderation = 'removed' LIMIT 1`
		);
		if (!notice && !removed) return;
		await this.logRefusal(userId, notice?.id || '');
		throw new RequestError(
			451,
			'This model is blocked after a copyright notice or by a moderator. If you hold the rights to it, write to the operator.'
		);
	}

	private async standingNotice(songHashes: string[]): Promise<string | undefined> {
		const notice = await queryFirst<{ id: string }>(
			this.surreal,
			surql`SELECT record::id(id) AS id FROM takedownNotice
				WHERE status IN ${standingStatuses} AND songHashes CONTAINSANY ${songHashes} LIMIT 1`
		);
		return notice?.id;
	}

	private async isBlocked(songHashes: string[]): Promise<boolean> {
		const blocked = await queryFirst(
			this.surreal,
			surql`SELECT id FROM ${songHashes.map(songRecord)} WHERE blockedAt != NONE`
		);
		return blocked !== undefined;
	}

	private async logRefusal(userId: string, noticeId: string): Promise<void> {
		const entry = {
			noticeId,
			action: 'upload refused',
			actor: userId,
			detail: '',
			createdAt: this.clock()
		};
		await this.surreal.query(surql`CREATE takedownLog CONTENT ${entry}`);
	}
}
