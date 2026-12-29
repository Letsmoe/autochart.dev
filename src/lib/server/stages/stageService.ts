/** Saving, sharing and deleting stages. What a stage holds never changes once it is saved. */
import { surql, type Surreal } from 'surrealdb';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { settleReports } from '#lib/server/moderation/settleReports.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { canViewSaber, findSaber, isSaberAccessible } from '#lib/server/sabers/saberRecords.ts';
import { pictureFormatOf, stagePictureOf } from '#lib/server/songs/mediaTools.ts';
import { ToolFailure } from '#lib/server/songs/runTool.ts';
import { hashContent } from '#lib/server/storage/blobStorage.ts';
import { createLock } from '#lib/server/storage/lock.ts';
import { stageLimits, type StageSummary } from '#lib/shared/stages.ts';
import {
	parseStage,
	shapeCopies,
	StageError,
	writtenStage,
	type StageContent
} from '#lib/stages/stageContent.ts';
import { renamedShow, stageIdsIn } from '#lib/stages/stageIds.ts';
import {
	findStage,
	stagePictureRecord,
	stageRecord,
	toSummary,
	type StageRow
} from './stageRecords';

export interface NewStage {
	name: unknown;
	isPublic: boolean;
	/** The stage as JSON, see `writtenStage`. */
	content: string;
	/** A PNG, JPEG or WebP of the stage as the editor shows it. */
	picture: Uint8Array;
}

export interface StageChange {
	name: unknown;
	isPublic: unknown;
}

interface ShapeUse {
	bytes: number;
	isShareable: boolean;
}

const unreadablePicture = 'The picture of the stage could not be read.';

function newStageId(): string {
	return crypto.randomUUID().replaceAll('-', '').slice(0, 20);
}

function parseName(value: unknown): string {
	if (typeof value === 'string') {
		const name = value.trim().replaceAll(/\s+/g, ' ');
		if (name.length >= 1 && name.length <= stageLimits.nameLength) return name;
	}
	throw new RequestError(400, `The name needs 1 to ${stageLimits.nameLength} characters.`);
}

function parseContent(text: string): StageContent {
	try {
		return parseStage(text);
	} catch (failure) {
		if (failure instanceof StageError) throw new RequestError(400, failure.message);
		throw failure;
	}
}

async function encodePicture(upload: Uint8Array): Promise<Uint8Array> {
	if (upload.length > stageLimits.pictureUploadBytes) {
		throw new RequestError(413, 'The picture of the stage is too large.');
	}
	const inputFormat = pictureFormatOf(upload);
	if (!inputFormat) throw new RequestError(400, unreadablePicture);
	try {
		return await stagePictureOf(upload, inputFormat);
	} catch (failure) {
		if (failure instanceof ToolFailure) throw new RequestError(400, unreadablePicture);
		throw failure;
	}
}

/** The same stage gives the same hash, whatever its elements are called. */
function hashOf(content: StageContent): string {
	let count = 0;
	const show = renamedShow(content.show, () => String(count++));
	return hashContent(new TextEncoder().encode(writtenStage({ ...content, show })));
}

export class StageService {
	/** So that uploads at the same time cannot pass the limits together. */
	private readonly withSaveLock = createLock();

	constructor(private readonly surreal: Surreal) {}

	async create(owner: SessionUser, stage: NewStage): Promise<StageSummary> {
		const name = parseName(stage.name);
		const content = parseContent(stage.content);
		const picture = await encodePicture(stage.picture);
		return this.withSaveLock(async () => {
			const shapes = await this.useShapes(owner, content);
			const text = writtenStage(content);
			const contentBytes = new TextEncoder().encode(text).length + picture.length + shapes.bytes;
			await this.assertRoom(owner, contentBytes);
			const contentHash = hashOf(content);
			if (stage.isPublic) {
				await this.assertMayShare(owner, content, contentHash, shapes);
			}
			const id = newStageId();
			const record = {
				owner: userRecord(owner.id),
				name,
				environmentName: content.environmentName,
				content: text,
				contentHash,
				contentBytes,
				isPublic: stage.isPublic,
				searchText: name
			};
			await this.surreal.query(surql`CREATE ${stagePictureRecord(id)} SET image = ${picture}`);
			await this.surreal.query(surql`CREATE ${stageRecord(id)} CONTENT ${record}`);
			await this.markPublished(id);
			return toSummary(await this.ownedStage(owner, id));
		});
	}

	/** Renames a stage, and shares it or takes it back. */
	async change(user: SessionUser, id: string, change: StageChange): Promise<StageSummary> {
		const stage = await this.changeableStage(user, id);
		const name = parseName(change.name);
		const isPublic = change.isPublic === true;
		if (isPublic) {
			const content = parseContent(stage.content);
			const shapes = await this.useShapes(user, content);
			await this.assertMayShare(user, content, stage.contentHash, shapes);
		}
		const changes = { name, isPublic, searchText: name };
		await this.surreal.query(surql`UPDATE ${stageRecord(id)} MERGE ${changes}`);
		await this.markPublished(id);
		return toSummary({ ...stage, name, isPublic });
	}

	/** The record of a removed stage stays, since it keeps its content from being shared again. */
	async delete(user: SessionUser, id: string): Promise<void> {
		await this.changeableStage(user, id);
		await this.deleteRecords(id);
	}

	/** Stages and the name on reports, for the deletion of an account. */
	async removeUserContent(userId: string): Promise<void> {
		const user = userRecord(userId);
		const ids = await queryRows<string>(
			this.surreal,
			surql`SELECT VALUE record::id(id) FROM stage WHERE owner = ${user}`
		);
		for (const id of ids) {
			await this.deleteRecords(id);
		}
		await this.surreal.query(
			surql`UPDATE stageReport SET reporter = NONE, contactAddress = NONE WHERE reporter = ${user}`
		);
		await this.surreal.query(
			surql`UPDATE level SET stageMakers -= ${user} WHERE stageMakers CONTAINS ${user}`
		);
	}

	/** "New" sorts by the first time a stage was shared. */
	private async markPublished(id: string): Promise<void> {
		await this.surreal.query(surql`UPDATE ${stageRecord(id)}
			SET publishedAt = time::now() WHERE isPublic AND publishedAt = NONE`);
	}

	/** Refuses shapes the user may not see, and more of them than a stage may show. */
	private async useShapes(user: SessionUser, { show }: StageContent): Promise<ShapeUse> {
		const copies = shapeCopies(show);
		if (copies.size > stageLimits.shapes) {
			throw new RequestError(400, `A stage uses up to ${stageLimits.shapes} uploaded shapes.`);
		}
		let [bytes, triangles, isShareable] = [0, 0, true];
		for (const [id, count] of copies) {
			const shape = await this.visibleShape(user, id);
			bytes += shape.modelSize;
			triangles += shape.triangles * count;
			isShareable &&= isSaberAccessible(shape);
		}
		if (triangles > stageLimits.shapeTriangles) {
			throw new RequestError(400, 'This stage shows too many copies of its uploaded shapes.');
		}
		return { bytes, isShareable };
	}

	private async visibleShape(user: SessionUser, id: string) {
		const shape = await findSaber(this.surreal, id);
		const isUsable = shape?.kind === 'shape' && !shape.takenDown && !shape.filesPurged;
		if (!isUsable || shape.moderation === 'removed' || !canViewSaber(shape, user)) {
			throw new RequestError(400, 'An uploaded shape of this stage is not available.');
		}
		return shape;
	}

	private async assertMayShare(
		user: SessionUser,
		{ show }: StageContent,
		contentHash: string,
		shapes: ShapeUse
	): Promise<void> {
		if (!shapes.isShareable) {
			throw new RequestError(403, 'A shape of this stage is not shared itself.');
		}
		if (await this.holdsOthers(user, stageIdsIn([show]))) {
			throw new RequestError(403, "This stage holds somebody else's elements.");
		}
		const removed = await queryFirst(
			this.surreal,
			surql`SELECT id FROM stage
				WHERE contentHash = ${contentHash} AND moderation = 'removed' LIMIT 1`
		);
		if (removed) throw new RequestError(403, 'A moderator removed this stage.');
	}

	private async holdsOthers(user: SessionUser, stageIds: string[]): Promise<boolean> {
		if (stageIds.length === 0) return false;
		const owners = await queryRows(
			this.surreal,
			surql`SELECT VALUE owner FROM ${stageIds.map(stageRecord)}
				WHERE owner != ${userRecord(user.id)}`
		);
		return owners.length > 0;
	}

	private async assertRoom(owner: SessionUser, addedBytes: number): Promise<void> {
		const sizes = await queryRows<number>(
			this.surreal,
			surql`SELECT VALUE contentBytes FROM stage WHERE owner = ${userRecord(owner.id)}`
		);
		const { stagesPerUser, accountBytes } = stageLimits;
		if (sizes.length >= stagesPerUser) {
			throw new RequestError(409, `An account holds up to ${stagesPerUser} stages.`);
		}
		if (sizes.reduce((sum, size) => sum + size, addedBytes) > accountBytes) {
			const megabytes = accountBytes / 1_000_000;
			throw new RequestError(409, `Your stages may take ${megabytes} MB. Delete one first.`);
		}
	}

	/** Others get the same answer as for a stage that does not exist. */
	private async ownedStage(user: SessionUser, id: string): Promise<StageRow> {
		const stage = await findStage(this.surreal, id);
		if (stage?.ownerId !== user.id) {
			throw new RequestError(404, 'There is no such stage among yours.');
		}
		return stage;
	}

	private async changeableStage(user: SessionUser, id: string): Promise<StageRow> {
		const stage = await this.ownedStage(user, id);
		if (stage.moderation === 'removed') {
			throw new RequestError(403, 'This stage was removed by a moderator.');
		}
		return stage;
	}

	private async deleteRecords(id: string): Promise<void> {
		const record = stageRecord(id);
		await this.surreal.query(settleReports('stage', record, { outcome: 'deleted' }));
		await this.surreal.query(surql`DELETE ${stagePictureRecord(id)}`);
		await this.surreal.query(surql`DELETE ${record}`);
	}
}
