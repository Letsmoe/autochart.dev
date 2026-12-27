import type { Snippet } from 'svelte';

/** One section of a legal page. */
export interface LegalSection {
	/** What its address ends in, after the `#`. */
	id: string;
	title: string;
	body: Snippet;
}
