/** The marks of comments in the timeline: a line along each commented part, at the lower edge of the song. */
import type { CommentThread } from './commentThreads';
import { labelWidth, waveBottom, xOfSeconds, type View } from './timelineDrawing';

/** Parts that overlap lie above each other, as far as there is room. */
const rows = 3;
const rowHeight = 6;
const lineHeight = 3;
const smallestWidth = 10;
const openColor = '#d7a6ff';
const doneColor = '#6f7799';
const chosenColor = '#ffffff';

export interface CommentMark {
	thread: CommentThread;
	left: number;
	right: number;
	/** Of the line. */
	top: number;
}

export function commentMarks(view: View, threads: CommentThread[]): CommentMark[] {
	const ends = Array<number>(rows).fill(-Infinity);
	return threads.map((thread) => {
		const left = xOfSeconds(view, thread.first.startSeconds);
		const right = Math.max(left + smallestWidth, xOfSeconds(view, thread.first.endSeconds));
		const free = ends.findIndex((end) => end < left);
		const row = Math.max(0, free);
		ends[row] = Math.max(ends[row], right + 2);
		return { thread, left, right, top: waveBottom - lineHeight - 1 - row * rowHeight };
	});
}

/** The comment at a point of the timeline. */
export function commentAt(
	view: View,
	threads: CommentThread[],
	{ x, y }: { x: number; y: number }
): CommentThread | undefined {
	if (x < labelWidth) return undefined;
	const mark = commentMarks(view, threads).find(
		({ left, right, top }) =>
			x >= left - 3 && x <= right + 3 && y >= top - 2 && y < top + rowHeight - 2
	);
	return mark?.thread;
}

export function drawCommentMarks(
	context: CanvasRenderingContext2D,
	view: View,
	threads: CommentThread[],
	chosenId: string
): void {
	for (const { thread, left, right, top } of commentMarks(view, threads)) {
		if (right < labelWidth || left > view.width) continue;
		context.fillStyle = openColor;
		if (thread.first.isDone) context.fillStyle = doneColor;
		if (thread.first.id === chosenId) context.fillStyle = chosenColor;
		context.beginPath();
		context.roundRect(left, top, right - left, lineHeight, 1.5);
		context.arc(left + 3, top + 1, 3.5, 0, 2 * Math.PI);
		context.fill();
	}
}
