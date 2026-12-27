/** Has the generator write a basic light show, which the mapper then goes on with. */
import {
	basicShowPrefix,
	beatTimes,
	heardSamples,
	writeBasicShow,
	type BasicShowOptions,
	type ShowThemeId
} from '#lib/choreography/index.ts';
import type { ElementShow } from '#lib/elements/model.ts';
import { songOf } from '#lib/preview/levelChoice.ts';
import type { EditorState } from './editorState.svelte';
import { GenerationTask } from './task.svelte';

export type ShowPart = 'song' | 'span';

const seedLimit = 2 ** 31;

export class BasicShows extends GenerationTask {
	/** From 0, sparse, to 1, full. */
	amount = $state(0.5);
	/** Left open, every show gets one by chance. */
	theme = $state<ShowThemeId>();
	hidesStage = $state(true);
	/** The last song that was read, since that takes longest. */
	private heard: { song: Uint8Array; samples: Float32Array } | undefined;
	/** The group around what was written last. */
	private latestId: string | undefined;

	constructor(private editor: EditorState) {
		super('light show');
	}

	/** Whether the show has something in it that was generated. */
	get hasWritten(): boolean {
		return this.editor.elements.groups.some(({ id }) => id.startsWith(basicShowPrefix));
	}

	/** Takes the place of the one written before, and leaves alone what the mapper built. */
	async write(part: ShowPart): Promise<boolean> {
		const { editor } = this;
		const { difficulty } = editor;
		const written = await this.run(({ signal }) => this.showFor(part, signal));
		if (written === undefined) {
			return false;
		}
		if (editor.difficulty.name !== difficulty.name) {
			this.error = 'The difficulty was changed meanwhile, so the show was not used.';
			return false;
		}
		const problem = editor.elements.takeWritten(written, this.replacedIds(part), this.hidesStage);
		if (problem) {
			this.error = problem;
			return false;
		}
		this.latestId = written.groups.at(-1)?.id;
		return true;
	}

	/** A show for the whole song replaces every generated one, and one for a part only the last one. */
	private replacedIds(part: ShowPart): string[] {
		const ids = this.editor.elements.groups.map(({ id }) => id);
		if (part === 'song') {
			return ids.filter((id) => id.startsWith(basicShowPrefix));
		}
		return ids.filter((id) => id === this.latestId);
	}

	private async showFor(part: ShowPart, signal: AbortSignal): Promise<ElementShow> {
		const { level, tempo, playback, span } = this.editor;
		this.progress = { stage: 'Listening to the song', fraction: 0.2 };
		const samples = await this.samplesOf(songOf(level));
		signal.throwIfAborted();
		this.progress = { stage: 'Writing the show', fraction: 0.6 };
		const options: BasicShowOptions = {
			beatsPerMinute: level.info.beatsPerMinute,
			amount: this.amount,
			seed: Math.floor(Math.random() * seedLimit),
			theme: this.theme
		};
		if (part === 'span' && span !== undefined) {
			options.part = [tempo.beat(span.firstSeconds), tempo.beat(span.endSeconds)];
		}
		const times = beatTimes(playback.durationSeconds, (beat) => tempo.seconds(beat));
		return writeBasicShow(samples, times, options, signal);
	}

	private async samplesOf(song: Uint8Array | undefined): Promise<Float32Array> {
		if (song === undefined) {
			throw new Error('This level has no song yet.');
		}
		if (this.heard?.song !== song) {
			this.heard = { song, samples: await heardSamples(song) };
		}
		return this.heard.samples;
	}
}
