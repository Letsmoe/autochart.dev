/** What makes up a lesson. */
import type { Tool } from '#lib/editor/editorState.svelte.ts';
import type { Beatmap } from '#lib/level/index.ts';
import type { Rule } from '../rules/finding.ts';
import type { SongId } from '../songs.ts';

export interface Lesson {
	id: string;
	title: string;
	/** What it is about, in one sentence for the list of lessons. */
	summary: string;
	/** What it is and why mappers do it, read while the clip plays. */
	about: string;
	/** What to listen or look for in the clip. */
	clip: string;
	/** The task, in a few sentences. */
	task: string;
	/** How to work the editor for this task. */
	controls: string[];
	hint: string;
	song: SongId;
	mode: 'notes' | 'lights';
	tools: Tool[];
	hasDirections: boolean;
	/** Offers arcs and chains. */
	joins: boolean;
	/** Lines per beat. */
	snap: number;
	/** The cut direction chosen at the start, a `CutDirection`. */
	direction: number;
	/** The section to fix or fill in. */
	start: () => Beatmap;
	solution: () => Beatmap;
	/** What the clip plays. */
	example: () => Beatmap;
	rules: Rule[];
}
