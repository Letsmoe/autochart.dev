/**
 * Publishing, changing and deleting sabers and shapes, together with their files. A published one never changes
 * its model. Files are shared by hash among them, so changes to them run one at a time. They can never be those
 * of levels: a model's begins with the mark of its format, and no archive, song or picture does.
 */
import { surql, type Surreal } from 'surrealdb';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows, retryOnConflict } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { settleReports } from '#lib/server/moderation/settleReports.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { hashContent, type BlobStorage } from '#lib/server/storage/blobStorage.ts';
import { createLock } from '#lib/server/storage/lock.ts';
import type { Staydown } from '#lib/server/takedowns/staydown.ts';
import { writeSaber } from '#lib/sabers/format.ts';
import { saberLimits, type SaberMesh } from '#lib/sabers/model.ts';
import type { ModelKind } from '#lib/shared/sabers.ts';
import type { SaberDetails } from './saberInput';
import { findSaber, isSaberOwner, saberRecord, type SaberRow } from './saberRecords';

export interface NewSaber {
	/** `saber` if it is missing. */
	kind?: ModelKind;
	details: SaberDetails;
	mesh: SaberMesh;
	/** The version of the words its maker agreed to. */
	licenceVersion: string;
}

function newSaberId(): string {
	return crypto.randomUUID().replaceAll('-', '').slice(0, 20);
}

export class SaberService {
	private readonly withFileLock = createLock();

	constructor(
		private readonly surreal: Surreal,
		private readonly storage: BlobStorage,
		private readonly staydown: Staydown
	) {}

	async publish(
		owner: SessionUser,
		{ kind = 'saber', details, mesh, licenceVersion }: NewSaber
	): Promise<string> {
		const model = writeSaber(mesh, kind);
		return this.withFileLock(async () => {
			await this.assertBelowLimit(owner, kind);
			await this.staydown.assertModelAllowed(owner.id, hashContent(model));
			const modelHash = await this.storage.put(model);
			const id = newSaberId();
			const content = {
				...details,
				kind,
				owner: userRecord(owner.id),
				modelHash,
				modelSize: model.length,
				triangles: mesh.indices.length / 3,
				licenceVersion,
				licenceAcceptedAt: new Date(),
				searchText: `${details.title} ${details.description}`,
				updatedAt: new Date()
			};
			await this.surreal.query(surql`CREATE ${saberRecord(id)} CONTENT ${content}`);
			await this.markPublished(id);
			return id;
		});
	}

	async changeDetails(user: SessionUser, id: string, details: SaberDetails): Promise<void> {
		const saber = await this.ownedSaber(user, id);
		if (saber.takenDown) {
			throw new RequestError(403, `This ${saber.kind} is taken down after a notice.`);
		}
		if (saber.moderation === 'removed') {
			throw new RequestError(403, `This ${saber.kind} was removed by a moderator.`);
		}
		const searchText = `${details.title} ${details.description}`;
		await this.surreal.query(
			surql`UPDATE ${saberRecord(id)} MERGE ${{ ...details, searchText, updatedAt: new Date() }}`
		);
		await this.markPublished(id);
	}

	/** The record of a removed saber stays, since it keeps its model from being published again. */
	async delete(user: SessionUser, id: string): Promise<void> {
		const saber = await this.ownedSaber(user, id);
		if (saber.moderation === 'removed') {
			throw new RequestError(403, `This ${saber.kind} was removed by a moderator.`);
		}
		await this.withFileLock(() => this.deleteRecords(id));
	}

	/** Takes the file of a saber away for good; the saber stays as a record. */
	async purgeFiles(id: string): Promise<void> {
		await this.withFileLock(async () => {
			await this.removeFileUnlessShared(id);
			await this.surreal.query(surql`UPDATE ${saberRecord(id)} SET filesPurged = true`);
		});
	}

	/** Sabers and the name on reports, for the deletion of an account. */
	async removeUserContent(userId: string): Promise<void> {
		const user = userRecord(userId);
		const ids = await queryRows<string>(
			this.surreal,
			surql`SELECT VALUE record::id(id) FROM saber WHERE owner = ${user}`
		);
		for (const id of ids) {
			await this.withFileLock(() => this.deleteRecords(id));
		}
		await this.surreal.query(
			surql`UPDATE saberReport SET reporter = NONE, contactAddress = NONE WHERE reporter = ${user}`
		);
	}

	async countDownload(id: string): Promise<void> {
		await retryOnConflict(async () => {
			await this.surreal.query(surql`UPDATE ${saberRecord(id)} SET downloadCount += 1`);
		});
	}

	/** Others get the same answer as for a saber that does not exist. */
	private async ownedSaber(user: SessionUser, id: string): Promise<SaberRow> {
		const saber = await findSaber(this.surreal, id);
		if (!saber || !isSaberOwner(saber, user)) {
			throw new RequestError(404, 'There is no such model among yours.');
		}
		return saber;
	}

	private async assertBelowLimit(owner: SessionUser, kind: ModelKind): Promise<void> {
		const sabers = await queryRows(
			this.surreal,
			surql`SELECT VALUE id FROM saber WHERE owner = ${userRecord(owner.id)} AND kind = ${kind}`
		);
		if (sabers.length >= saberLimits.sabersPerUser) {
			throw new RequestError(409, `An account holds up to ${saberLimits.sabersPerUser} ${kind}s.`);
		}
	}

	/** "New" sorts by the first time a saber became public. */
	private async markPublished(id: string): Promise<void> {
		await this.surreal.query(surql`UPDATE ${saberRecord(id)}
			SET publishedAt = time::now() WHERE visibility = 'public' AND publishedAt = NONE`);
	}

	/** The file goes first: after a failure, the record still names what is left to delete. */
	private async deleteRecords(id: string): Promise<void> {
		const record = saberRecord(id);
		await this.removeFileUnlessShared(id);
		await this.surreal.query(settleReports('saber', record, { outcome: 'deleted' }));
		await this.surreal.query(surql`DELETE ${record}`);
	}

	private async removeFileUnlessShared(id: string): Promise<void> {
		const saber = await findSaber(this.surreal, id);
		if (!saber || saber.filesPurged) return;
		const other = await queryFirst(
			this.surreal,
			surql`SELECT id FROM saber WHERE modelHash = ${saber.modelHash}
				AND id != ${saberRecord(id)} AND filesPurged = false LIMIT 1`
		);
		if (!other) await this.storage.remove(saber.modelHash);
	}
}
