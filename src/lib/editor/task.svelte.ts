/** One generation at a time, with its progress, cancelling and error. */
import { track } from '#lib/analytics/analytics.ts';
import { reportActivity } from '#lib/components/site/reportActivity.ts';
import type { GenerationHooks, GenerationProgress } from '#lib/generation/index.ts';

/** What is generated. */
export type TaskKind = 'level' | 'song' | 'difficulties' | 'part' | 'light show' | 'stage lights';

export class GenerationTask {
	progress = $state.raw<GenerationProgress>();
	error = $state('');
	private abort: AbortController | undefined;

	constructor(private readonly kind: TaskKind) {}

	get running(): boolean {
		return this.progress !== undefined;
	}

	/** Undefined if it failed or was cancelled. */
	async run<Result>(
		work: (hooks: GenerationHooks) => Promise<Result>
	): Promise<Result | undefined> {
		const abort = new AbortController();
		const startedAt = performance.now();
		let outcome = 'done';
		this.abort = abort;
		this.error = '';
		this.progress = { stage: 'Starting', fraction: 0 };
		try {
			return await work({
				signal: abort.signal,
				onProgress: (progress) => (this.progress = progress)
			});
		} catch (failure) {
			outcome = 'cancelled';
			if (!abort.signal.aborted) {
				outcome = 'failed';
				this.error = (failure as Error).message;
			}
			return undefined;
		} finally {
			this.progress = undefined;
			const seconds = Math.round((performance.now() - startedAt) / 1000);
			track('generation finished', { kind: this.kind, outcome, seconds });
			if (this.kind === 'level' && outcome === 'done') reportActivity('levelGenerated');
		}
	}

	cancel(): void {
		this.abort?.abort();
	}
}
