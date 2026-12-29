/**
 * Keeps versions of the edited level by itself, and on request. While several people edit, the server does the
 * former, see `progressVersions.ts`.
 */
import type { Level } from '#lib/level/index.ts';
import type { VersionReason } from '#lib/shared/versions.ts';
import { dueReason, isLargeChange } from '#lib/versions/thinning.ts';
import type { EditorState } from '../editorState.svelte';
import { keepVersion, sendVersions } from './versionStore';

export class VersionKeeper {
	private previous: Level;
	private lastKeptAt: number | undefined;
	private lastChangeAt: number | undefined;
	/** One after the other, so that each sees the one before. */
	private keeping: Promise<void> = Promise.resolve();

	constructor(
		private readonly editor: EditorState,
		private readonly isSignedIn: boolean
	) {
		this.previous = editor.level;
	}

	/** To be called with every new state of the level. */
	notice(level: Level): void {
		const before = this.previous;
		this.previous = level;
		if (before === level || this.editor.sharing !== undefined) return;
		const now = Date.now();
		const moments = { lastKeptAt: this.lastKeptAt, lastChangeAt: this.lastChangeAt };
		const reason = dueReason(moments, now, isLargeChange(before, level));
		this.lastChangeAt = now;
		if (reason === undefined) return;
		this.keep(before, reason).catch((failure: unknown) =>
			console.warn('A version could not be kept', failure)
		);
	}

	/** Resolves once it is in the browser, and in the account if that takes it. */
	keep(level: Level, reason: VersionReason, name = ''): Promise<void> {
		if (reason !== 'named') this.lastKeptAt = Date.now();
		const kept = this.keeping.then(async () => {
			await keepVersion(this.editor.progressId, level, reason, name);
			if (this.isSignedIn) await sendVersions(this.editor.progressId);
		});
		this.keeping = kept.catch(() => {});
		return kept;
	}
}
