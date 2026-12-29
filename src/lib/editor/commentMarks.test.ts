import { describe, expect, it } from 'vitest';
import type { SectionComment } from '#lib/shared/sectionComments.ts';
import { commentAt, commentMarks } from './commentMarks';
import type { CommentThread } from './commentThreads';
import type { View } from './timelineDrawing';

const view = { width: 800, height: 300, cursorSeconds: 12, zoom: 40 } as View;

function thread(id: string, startSeconds: number, endSeconds: number): CommentThread {
	return { first: { id, startSeconds, endSeconds } as SectionComment, answers: [] };
}

describe('the marks of comments', () => {
	const threads = [thread('long', 10, 14), thread('inside', 11, 11), thread('apart', 16, 17)];

	it('lie above each other where they overlap', () => {
		const [long, inside, apart] = commentMarks(view, threads);
		expect(inside.top).toBeLessThan(long.top);
		expect(apart.top).toBe(long.top);
		expect(inside.right - inside.left).toBeGreaterThan(0);
	});

	it('are found under the pointer', () => {
		const [long, inside] = commentMarks(view, threads);
		expect(commentAt(view, threads, { x: long.right - 1, y: long.top })?.first.id).toBe('long');
		expect(commentAt(view, threads, { x: inside.left, y: inside.top })?.first.id).toBe('inside');
		expect(commentAt(view, threads, { x: long.right - 1, y: long.top + 40 })).toBeUndefined();
	});
});
