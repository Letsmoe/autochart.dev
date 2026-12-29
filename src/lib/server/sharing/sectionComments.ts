/** What viewers and mappers say about a span of a level in progress. The caller has checked that they may see it. */
import { BoundQuery, RecordId, surql, type Surreal } from 'surrealdb';
import { may, type SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import { blockedRecords } from '#lib/server/friends/friendRecords.ts';
import { parseCommentText } from '#lib/server/levels/comments.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { logDecision } from '#lib/server/moderation/moderation.ts';
import { readBadges } from '#lib/server/profiles/profileRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { emptyBadge } from '#lib/shared/profiles.ts';
import {
	sectionCommentLimits,
	type NewSectionComment,
	type SectionComment
} from '#lib/shared/sectionComments.ts';
import type { SharedLevels } from './sharedLevels';
import { progressRecordOf } from './sharedRecords';

const commentId = /^[a-z0-9]{10,40}$/;
const missing = 'There is no such comment.';

type CommentRow = Omit<SectionComment, 'authorBadge' | 'isMapper' | 'createdAt' | 'parentId'> & {
	parentId?: string;
	createdAt: unknown;
};

export interface Reader {
	user: SessionUser | undefined;
	/** Whether they edit the level. */
	isMapper: boolean;
}

const fields = `record::id(id) AS id, IF parent != NONE { record::id(parent) } AS parentId, difficulty,
	startSeconds, endSeconds, text, record::id(author) AS authorId, author.name AS authorName, isDone,
	isHidden, createdAt`;

function commentRecord(id: string): RecordId {
	if (!commentId.test(id)) throw new RequestError(404, missing);
	return new RecordId('sectionComment', id);
}

function isMoment(value: unknown): value is number {
	return typeof value === 'number' && value >= 0 && value <= sectionCommentLimits.seconds;
}

export function parseSectionComment(body: Record<string, unknown>): NewSectionComment {
	const { parentId = '', difficulty = '', startSeconds = 0, endSeconds = 0 } = body;
	const text = parseCommentText(body.text);
	if (typeof parentId !== 'string' || typeof difficulty !== 'string') {
		throw new RequestError(400, 'That is no comment.');
	}
	if (!isMoment(startSeconds) || !isMoment(endSeconds) || endSeconds < startSeconds) {
		throw new RequestError(400, 'Choose a part of the song.');
	}
	return { parentId, difficulty, startSeconds, endSeconds, text };
}

export class SectionComments {
	constructor(
		private readonly surreal: Surreal,
		private readonly sharedLevels: SharedLevels
	) {}

	/** Oldest first. Leaves out suspended accounts and those that the reader blocked or is blocked by. */
	async list(levelId: string, { user, isMapper }: Reader): Promise<SectionComment[]> {
		const blocked = await this.blockedFor(user);
		const comments = (await this.read(levelId)).filter(
			(comment) => !blocked.has(comment.authorId) && (isMapper || !comment.isHidden)
		);
		const shown = new Set(comments.map(({ id }) => id));
		return comments.filter(({ parentId }) => parentId === '' || shown.has(parentId));
	}

	private async blockedFor(user: SessionUser | undefined): Promise<Set<string>> {
		if (!user) return new Set();
		return new Set((await blockedRecords(this.surreal, user.id)).map(idOf));
	}

	private async read(levelId: string, condition = surql``): Promise<SectionComment[]> {
		const query = new BoundQuery(`SELECT ${fields} FROM sectionComment WHERE level = `)
			.append(surql`${progressRecordOf(levelId)} AND author.suspended != true `)
			.append(condition)
			.append(surql` ORDER BY createdAt LIMIT ${sectionCommentLimits.perLevel}`);
		const rows = await queryRows<CommentRow>(this.surreal, query);
		if (rows.length === 0) return [];
		const authors = rows.map(({ authorId }) => authorId);
		const badges = await readBadges(this.surreal, authors);
		const editors = await this.sharedLevels.editorsOf(levelId);
		return rows.map(({ parentId = '', ...row }) => ({
			...row,
			parentId,
			authorBadge: badges.get(row.authorId) || emptyBadge,
			isMapper: editors.includes(row.authorId),
			createdAt: String(row.createdAt)
		}));
	}

	async add(
		author: SessionUser,
		levelId: string,
		isMapper: boolean,
		sent: NewSectionComment
	): Promise<SectionComment> {
		const parent = await this.answered(levelId, isMapper, sent.parentId);
		await this.assertWelcome(author, levelId, isMapper, parent);
		await this.assertBelowLimit(levelId);
		if (!parent) await this.assertDifficulty(levelId, sent.difficulty);
		const { difficulty, startSeconds, endSeconds } = parent || sent;
		const content = {
			level: progressRecordOf(levelId),
			author: userRecord(author.id),
			parent: parent && commentRecord(parent.id),
			difficulty,
			startSeconds,
			endSeconds,
			text: sent.text
		};
		const created = await queryFirst<{ id: RecordId }>(
			this.surreal,
			surql`CREATE sectionComment CONTENT ${content} RETURN id`
		);
		if (!created) throw new Error('The database returned no comment');
		const comment = await this.find(levelId, idOf(created.id));
		await this.tell(levelId, comment, parent?.isHidden === true);
		return comment;
	}

	/** The thread that a comment is added to. An answer to an answer is not possible. */
	private async answered(levelId: string, isMapper: boolean, parentId: string) {
		if (parentId === '') return undefined;
		const parent = await this.find(levelId, parentId);
		if (parent.parentId !== '' || (parent.isHidden && !isMapper)) {
			throw new RequestError(404, missing);
		}
		return parent;
	}

	private async assertWelcome(
		author: SessionUser,
		levelId: string,
		isMapper: boolean,
		parent: SectionComment | undefined
	): Promise<void> {
		const blocked = await this.blockedFor(author);
		if (parent && blocked.has(parent.authorId)) {
			throw new RequestError(403, 'You cannot answer this comment.');
		}
		if (isMapper) return;
		const editors = await this.sharedLevels.editorsOf(levelId);
		if (editors.some((editor) => blocked.has(editor))) {
			throw new RequestError(403, 'You cannot comment on this level.');
		}
	}

	private async assertBelowLimit(levelId: string): Promise<void> {
		const counted = await queryFirst<{ total: number }>(
			this.surreal,
			surql`SELECT count() AS total FROM sectionComment
				WHERE level = ${progressRecordOf(levelId)} GROUP ALL`
		);
		if (Number(counted?.total || 0) < sectionCommentLimits.perLevel) return;
		throw new RequestError(409, 'This level has as many comments as it can hold.');
	}

	private async assertDifficulty(levelId: string, wanted: string): Promise<void> {
		const room = await this.sharedLevels.rooms.open(levelId);
		const isKnown = room.shared.level.difficulties.some(
			({ characteristic, name }) => `${characteristic}/${name}` === wanted
		);
		if (!isKnown) throw new RequestError(409, 'This difficulty does not exist any more.');
	}

	private async find(levelId: string, id: string): Promise<SectionComment> {
		const [comment] = await this.read(levelId, surql`AND id = ${commentRecord(id)}`);
		if (comment === undefined) throw new RequestError(404, missing);
		return comment;
	}

	/** For the mappers of the level. */
	async setDone(levelId: string, id: string, isDone: boolean): Promise<void> {
		await this.find(levelId, id);
		await this.surreal.query(surql`UPDATE ${commentRecord(id)} SET isDone = ${isDone}`);
		await this.tellThread(levelId, id);
	}

	/** For the mappers of the level, who go on seeing it. */
	async setHidden(levelId: string, id: string, isHidden: boolean): Promise<void> {
		await this.find(levelId, id);
		await this.surreal.query(surql`UPDATE ${commentRecord(id)} SET isHidden = ${isHidden}`);
		await this.tellThread(levelId, id);
	}

	/** For the author and for moderators of comments, whose removals are logged. Answers go along. */
	async remove(user: SessionUser, levelId: string, id: string, title: string): Promise<void> {
		const comment = await this.find(levelId, id);
		const isAuthor = comment.authorId === user.id;
		if (!isAuthor && !may(user, 'comments')) {
			throw new RequestError(403, 'You can only delete your own comments.');
		}
		await this.surreal.query(surql`DELETE ${commentRecord(id)}`);
		await this.tellGone(levelId, id);
		if (isAuthor) return;
		const decision = { admin: user, targetId: comment.authorId, note: comment.text };
		await this.surreal.query(logDecision(decision, 'remove comment', title));
	}

	/** For the deletion of an account. */
	async removeCommentsOf(userId: string): Promise<void> {
		const author = userRecord(userId);
		const comments = await queryRows<{ id: string; levelId: string }>(
			this.surreal,
			surql`SELECT record::id(id) AS id, record::id(level) AS levelId
				FROM sectionComment WHERE author = ${author}`
		);
		await this.surreal.query(surql`DELETE sectionComment WHERE author = ${author}`);
		for (const { id, levelId } of comments) await this.tellGone(levelId, id);
	}

	/** Viewers may not have known the answers before the comment was shown again. */
	private async tellThread(levelId: string, id: string): Promise<void> {
		const record = commentRecord(id);
		const thread = await this.read(levelId, surql`AND (id = ${record} OR parent = ${record})`);
		const first = thread.find((comment) => comment.id === id);
		const isHidden = first?.isHidden === true || (await this.isParentHidden(levelId, first));
		for (const comment of thread) await this.tell(levelId, comment, isHidden);
	}

	private async isParentHidden(levelId: string, comment: SectionComment | undefined) {
		if (comment === undefined || comment.parentId === '') return false;
		return (await this.find(levelId, comment.parentId)).isHidden;
	}

	private async tell(
		levelId: string,
		comment: SectionComment,
		isThreadHidden: boolean
	): Promise<void> {
		const event = { kind: 'comment' as const, comment };
		await this.sharedLevels.rooms.withOpen(levelId, (room) => {
			room.sendOf(comment.authorId, event);
			if (comment.isHidden || isThreadHidden) {
				room.crowd.sendOf('', { kind: 'commentGone', id: comment.id });
				return;
			}
			room.crowd.sendOf(comment.authorId, event);
		});
	}

	private async tellGone(levelId: string, id: string): Promise<void> {
		const event = { kind: 'commentGone' as const, id };
		await this.sharedLevels.rooms.withOpen(levelId, (room) => {
			room.sendAll(event);
			room.crowd.sendOf('', event);
		});
	}
}
