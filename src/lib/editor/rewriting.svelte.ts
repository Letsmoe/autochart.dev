/** Has the generator write parts of the difficulty anew, in the style of the notes around them. */
/* eslint-disable svelte/prefer-svelte-reactivity -- the selection is replaced, never changed in place */
import { showToast } from '#lib/components/ui/index.ts';
import { TempoMap } from '#lib/level/index.ts';
import { songOf } from '#lib/preview/levelChoice.ts';
import type { Span } from './continuation';
import { listsOfPart, sameDifficulty } from './difficulties';
import type { EditorState } from './editorState.svelte';
import {
	generatePart,
	usualAmounts,
	withGeneratedPart,
	type GeneratedPart,
	type Regeneration
} from './generate';
import { between, type Selection } from './operations';
import { GenerationTask } from './task.svelte';

/** So that rounding neither leaves out what lies on the edge nor takes its neighbour. */
const edgeSeconds = 0.02;
/** With less room than this before the song ends, there is nothing worth writing. */
const shortestRestSeconds = 2;

export class Rewriting extends GenerationTask {
	/** For everything that is written from now on. */
	amounts = $state({ ...usualAmounts });

	/** What was written last, and the span it was written for, which its notes need not fill. */
	private latest: { selection: Selection; span: Span } | undefined;

	constructor(private editor: EditorState) {
		super('part');
	}

	/** From the first to the last selected object. */
	private selectedSpan(): Span | undefined {
		const { selection, tempo } = this.editor;
		if (this.latest !== undefined && this.latest.selection === selection) {
			return this.latest.span;
		}
		if (selection.size === 0) {
			return undefined;
		}
		const beats = [...selection].map((item) => item.beat);
		return {
			firstSeconds: tempo.seconds(Math.min(...beats)) - edgeSeconds,
			endSeconds: tempo.seconds(Math.max(...beats)) + edgeSeconds
		};
	}

	/** What it writes is selected afterwards, so that it can be written again until it fits. */
	async regenerateSelection(): Promise<void> {
		const span = this.selectedSpan();
		if (span === undefined) {
			showToast('Select what you want to have written again.');
			return;
		}
		let part: Regeneration['part'] = 'notes';
		if (this.editor.mode === 'lights') {
			part = 'lights';
		}
		if (await this.rewrite({ part, span })) {
			this.select({ part, span });
		}
	}

	/** Replaces everything after the selection, or after the last note without one. */
	async continueNotes(): Promise<void> {
		const { selection, difficulty, tempo, playback } = this.editor;
		const { notes } = difficulty.beatmap;
		let span = this.selectedSpan();
		const last = notes[notes.length - 1];
		if (selection.size === 0 && last !== undefined) {
			const seconds = tempo.seconds(last.beat);
			span = { firstSeconds: seconds, endSeconds: seconds + edgeSeconds };
		}
		if (span === undefined) {
			showToast('Place some notes first. The rest of the song then follows their style.');
			return;
		}
		if (playback.durationSeconds - span.endSeconds < shortestRestSeconds) {
			showToast('The notes already reach the end of the song.');
			return;
		}
		const rest = { firstSeconds: span.endSeconds, endSeconds: Infinity };
		if (await this.rewrite({ part: 'notes', span: rest })) {
			showToast('The rest of the song is written. Undo takes it back.', 'info');
		}
	}

	/** Whether the current difficulty got the new part. */
	async rewrite(request: Regeneration): Promise<boolean> {
		if (this.running) {
			return false;
		}
		const { level, difficulty, content } = this.editor;
		const amounts = { ...this.amounts };
		const generated = await this.run((hooks) =>
			generatePart(level, difficulty, content.environmentName, { ...request, amounts }, hooks)
		);
		const isTakenIn = generated !== undefined && this.takeIn(generated, songOf(level));
		if (this.error) {
			showToast(this.error, 'error');
		}
		return isTakenIn;
	}

	/** Puts it into the level as it is now, which may have been edited meanwhile. */
	private takeIn(generated: GeneratedPart, song: Uint8Array | undefined): boolean {
		const { editor } = this;
		const target = editor.level.difficulties.find((other) =>
			sameDifficulty(other, generated.target)
		);
		if (target === undefined || songOf(editor.level) !== song) {
			this.error = 'The song or the difficulty was changed meanwhile, so the result was not used.';
			return false;
		}
		editor.selection = new Set();
		editor.setLevel(withGeneratedPart(editor.level, target, generated));
		return sameDifficulty(editor.difficulty, target);
	}

	private select({ part, span }: { part: Regeneration['part']; span: Span }): void {
		const { editor } = this;
		const { beatmap } = editor.difficulty;
		const tempo = new TempoMap(editor.level.info.beatsPerMinute, beatmap.bpmEvents);
		const [first, end] = [tempo.beat(span.firstSeconds), tempo.beat(span.endSeconds)];
		editor.selection = new Set(between(beatmap, listsOfPart(part), first, end));
		this.latest = { selection: editor.selection, span };
	}
}
