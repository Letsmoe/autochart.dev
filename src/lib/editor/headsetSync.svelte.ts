/** Asks the server again and again whether the linked headsets have the open level as it is now. */
import type { LevelSync } from '#lib/shared/headsets.ts';
import { progressPath } from '#lib/shared/levelsInProgress.ts';
import { summaryOf, type SyncSummary } from './syncSummary';

const openCheckMilliseconds = 5000;
const backgroundCheckMilliseconds = 30_000;

interface Watched {
	/** Undefined if there is nothing to ask for, as without an account. */
	levelId: string | undefined;
	/** Whether the account has the latest changes. */
	isSaved: boolean;
	/** Whether somebody is looking at the details. */
	isOpen: boolean;
}

export class HeadsetSync {
	isLinked = $state(false);
	/** Undefined until the server has answered for the level as it is now. */
	answer = $state.raw<LevelSync>();
	hasFailed = $state(false);
	readonly isSaved: boolean = $derived.by(() => this.watched().isSaved);
	/** Undefined without a linked headset. */
	readonly summary: SyncSummary | undefined = $derived.by(() => {
		if (!this.isLinked) return undefined;
		return summaryOf(this.answer, this.isSaved);
	});
	private readonly levelId = $derived.by(() => this.watched().levelId);
	private readonly isOpen = $derived.by(() => this.watched().isOpen);

	/** To be created with a component, which it ends with. */
	constructor(
		hasHeadset: boolean,
		private readonly watched: () => Watched
	) {
		this.isLinked = hasHeadset;
		// An older answer would call the headsets up to date after a change
		$effect(() => {
			if (this.levelId === undefined || !this.isSaved) return;
			return () => {
				this.answer = undefined;
				this.hasFailed = false;
			};
		});
		$effect(() => this.keepChecking());
	}

	private keepChecking(): (() => void) | undefined {
		const { levelId, isOpen } = this;
		if (levelId === undefined || !this.isSaved) return undefined;
		if (!isOpen && !this.isLinked) return undefined;
		const stop = new AbortController();
		let interval = backgroundCheckMilliseconds;
		if (isOpen) interval = openCheckMilliseconds;
		void this.check(levelId, stop.signal);
		const timer = setInterval(() => {
			if (!document.hidden) void this.check(levelId, stop.signal);
		}, interval);
		return () => {
			clearInterval(timer);
			stop.abort();
		};
	}

	private async check(levelId: string, signal: AbortSignal): Promise<void> {
		try {
			const address = `${progressPath}/${encodeURIComponent(levelId)}/headsets`;
			const response = await fetch(address, { signal });
			if (!response.ok) throw new Error(`Status ${response.status}`);
			const answer = (await response.json()) as LevelSync;
			if (signal.aborted) return;
			this.answer = answer;
			this.isLinked = answer.headsets.length > 0;
			this.hasFailed = false;
		} catch (failure) {
			if (signal.aborted) return;
			console.warn('The headsets could not be checked', failure);
			this.hasFailed = true;
		}
	}
}
