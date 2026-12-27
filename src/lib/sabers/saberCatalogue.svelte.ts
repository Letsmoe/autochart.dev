/** The sabers to choose from: the site's own designs, the visitor's uploads and what others published. */
import type { SaberCard, SaberPage } from '#lib/shared/sabers.ts';
import { ownSabers } from './ownSabers';

const typingPauseMilliseconds = 250;

function includes(title: string, text: string): boolean {
	return title.toLowerCase().includes(text.trim().toLowerCase());
}

async function fetchPage(text: string, page: number): Promise<SaberPage> {
	const parameters = new URLSearchParams({ query: text.trim(), page: String(page) });
	const response = await fetch(`/api/sabers?${parameters}`);
	if (!response.ok) {
		throw new Error('The sabers could not be loaded.');
	}
	return (await response.json()) as SaberPage;
}

/** The name of a published saber, or nothing if the site does not show it to everybody. */
export async function publishedSaberTitle(id: string): Promise<string | undefined> {
	const response = await fetch(`/api/v1/sabers/${id}`);
	if (!response.ok) {
		return undefined;
	}
	const { title } = (await response.json()) as { title: string };
	return title;
}

/** Searches as the visitor types and gets further pages one by one. */
export class SaberCatalogue {
	text = $state('');
	loading = $state(false);
	failed = $state(false);
	hasMore = $state(false);
	private uploads = $state.raw<SaberCard[]>([]);
	private published = $state.raw<SaberCard[]>([]);
	private page = 0;
	/** Answers to earlier requests come too late. */
	private request = 0;
	private typing: ReturnType<typeof setTimeout> | undefined;

	designs = $derived(ownSabers.filter(({ title }) => includes(title, this.text)));
	mine = $derived(
		this.uploads.filter(
			({ title, takenDown, moderation }) =>
				includes(title, this.text) && !takenDown && moderation === 'visible'
		)
	);
	/** Without the visitor's own, which are listed already. */
	others = $derived(
		this.published.filter(({ id }) => !this.uploads.some((upload) => upload.id === id))
	);
	isEmpty = $derived(
		!this.loading && this.designs.length + this.mine.length + this.others.length === 0
	);

	search(text: string): void {
		this.text = text;
		clearTimeout(this.typing);
		this.typing = setTimeout(() => void this.start(), typingPauseMilliseconds);
	}

	start(): Promise<void> {
		return this.load(0);
	}

	async more(): Promise<void> {
		if (this.hasMore && !this.loading) {
			await this.load(this.page + 1);
		}
	}

	private async load(page: number): Promise<void> {
		const request = ++this.request;
		this.loading = true;
		this.failed = false;
		try {
			const found = await fetchPage(this.text, page);
			if (request === this.request) {
				this.show(found, page);
			}
		} catch {
			this.failed ||= request === this.request;
		} finally {
			this.loading &&= request !== this.request;
		}
	}

	private show({ sabers, hasMore, mine }: SaberPage, page: number): void {
		this.page = page;
		this.hasMore = hasMore;
		if (page > 0) {
			this.published = [...this.published, ...sabers];
			return;
		}
		this.published = sabers;
		this.uploads = mine;
	}
}
