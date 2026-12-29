/** The comments on a level that several people edit or watch, kept up to date by its live events. */
import type { NewSectionComment, SectionComment } from '#lib/shared/sectionComments.ts';
import { threadsOf, withComment, withoutComment } from './commentThreads';
import { request } from './sharingRequests';

type CommentEvent =
	{ kind: 'comment'; comment: SectionComment } | { kind: 'commentGone'; id: string };

export class LevelComments {
	private all = $state.raw<SectionComment[]>([]);
	/** The thread that was clicked in the timeline or the list. */
	chosenId = $state('');
	readonly threads = $derived(threadsOf(this.all));

	/** `path` is the level's, as mappers or as viewers get to it. */
	constructor(private readonly path: string) {}

	/** Also after a lost connection, since the events of that time are missing. */
	async load(): Promise<void> {
		try {
			const response = await request(`${this.path}/comments`, 'GET');
			this.all = (await response.json()) as SectionComment[];
		} catch (failure) {
			console.warn('The comments could not be loaded', failure);
		}
	}

	receive(event: CommentEvent): void {
		if (event.kind === 'commentGone') {
			this.all = withoutComment(this.all, event.id);
			return;
		}
		this.all = withComment(this.all, event.comment);
	}

	async add(comment: NewSectionComment): Promise<void> {
		const response = await request(`${this.path}/comments`, 'POST', comment);
		const added = (await response.json()) as SectionComment;
		this.receive({ kind: 'comment', comment: added });
		if (added.parentId === '') this.chosenId = added.id;
	}

	async remove(id: string): Promise<void> {
		await request(`${this.path}/comments/${encodeURIComponent(id)}`, 'DELETE');
		this.receive({ kind: 'commentGone', id });
	}

	/** For mappers. The new state comes as an event. */
	async change(id: string, change: { isDone?: boolean; isHidden?: boolean }): Promise<void> {
		await request(`${this.path}/comments/${encodeURIComponent(id)}`, 'PATCH', change);
	}
}
