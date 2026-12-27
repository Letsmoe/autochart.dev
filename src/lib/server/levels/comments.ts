/** What accounts say about levels. Whether they may see the level is checked by the caller. */
import { RecordId, surql, type Surreal } from 'surrealdb';
import { may, type SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { logDecision } from '#lib/server/moderation/moderation.ts';
import { readBadge, readBadges } from '#lib/server/profiles/profileRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { commentLength, type CommentPage, type LevelComment } from '#lib/shared/comments.ts';
import { emptyBadge, type ProfileBadge } from '#lib/shared/profiles.ts';
import { levelRecord, userRecord, type LevelRow } from './levelRecords';

const commentsPerPage = 20;
const commentId = /^[a-z0-9]{10,40}$/;

type CommentRow = Omit<LevelComment, 'createdAt' | 'authorBadge'> & { createdAt: unknown };

function toComment(row: CommentRow, authorBadge: ProfileBadge = emptyBadge): LevelComment {
	const { id, text, authorId, authorName, createdAt } = row;
	return { id, text, authorId, authorName, authorBadge, createdAt: String(createdAt) };
}

export function parseCommentText(text: unknown): string {
	if (typeof text !== 'string') {
		throw new RequestError(400, 'Send JSON like { "text": "Great flow!" }.');
	}
	const trimmed = text.trim();
	if (trimmed === '') throw new RequestError(400, 'Write something first.');
	// Counted like the database does, where an emoji is one character
	if ([...trimmed].length > commentLength) {
		throw new RequestError(400, `A comment may have ${commentLength} characters.`);
	}
	return trimmed;
}

export class CommentService {
	constructor(private readonly surreal: Surreal) {}

	/** Leaves out suspended accounts. */
	async list(levelId: string, skip = 0): Promise<CommentPage> {
		const rows = await queryRows<CommentRow>(
			this.surreal,
			surql`SELECT record::id(id) AS id, text, createdAt, record::id(author) AS authorId,
				author.name AS authorName FROM levelComment
				WHERE level = ${levelRecord(levelId)} AND author.suspended = false
				ORDER BY createdAt DESC LIMIT ${commentsPerPage + 1} START ${skip}`
		);
		const shown = rows.slice(0, commentsPerPage);
		const badges = await readBadges(
			this.surreal,
			shown.map((row) => row.authorId)
		);
		return {
			comments: shown.map((row) => toComment(row, badges.get(row.authorId))),
			hasMore: rows.length > commentsPerPage
		};
	}

	async add(author: SessionUser, levelId: string, text: string): Promise<LevelComment> {
		const content = { level: levelRecord(levelId), author: userRecord(author.id), text };
		const created = await queryFirst<CommentRow>(
			this.surreal,
			surql`CREATE levelComment CONTENT ${content}
				RETURN record::id(id) AS id, text, createdAt, record::id(author) AS authorId,
				author.name AS authorName`
		);
		if (!created) throw new Error('The database returned no comment');
		return toComment(created, await readBadge(this.surreal, author.id));
	}

	/** For the author and for moderators of comments, whose removals are logged. */
	async remove(user: SessionUser, level: LevelRow, id: string): Promise<void> {
		const comment = await this.find(level, id);
		if (!comment) throw new RequestError(404, 'There is no such comment.');
		const isAuthor = comment.authorId === user.id;
		if (!isAuthor && !may(user, 'comments')) {
			throw new RequestError(403, 'You can only delete your own comments.');
		}
		await this.surreal.query(surql`DELETE ${new RecordId('levelComment', id)}`);
		if (isAuthor) return;
		const decision = { admin: user, targetId: comment.authorId, note: comment.text };
		await this.surreal.query(logDecision(decision, 'remove comment', level.title));
	}

	/** For the deletion of an account. */
	async removeCommentsOf(userId: string): Promise<void> {
		await this.surreal.query(surql`DELETE levelComment WHERE author = ${userRecord(userId)}`);
	}

	private async find(level: LevelRow, id: string) {
		if (!commentId.test(id)) return undefined;
		return queryFirst<{ text: string; authorId: string }>(
			this.surreal,
			surql`SELECT text, record::id(author) AS authorId
				FROM ${new RecordId('levelComment', id)} WHERE level = ${levelRecord(level.id)}`
		);
	}
}
