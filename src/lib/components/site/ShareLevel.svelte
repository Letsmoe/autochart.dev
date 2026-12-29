<!-- @component Everything to share a level with: its link, a video of a play, and its preview for other websites. -->
<script lang="ts">
	import FilmStripIcon from 'phosphor-svelte/lib/FilmStripIcon';
	import ShareNetworkIcon from 'phosphor-svelte/lib/ShareNetworkIcon';
	import { formatPercent } from '#lib/components/rankings/numbers.ts';
	import { Button, Dialog } from '#lib/components/ui/index.ts';
	import type { DifficultySummary } from '#lib/shared/catalogue.ts';
	import type { ChartBoard, ChartPlace } from '#lib/shared/rankings/boards.ts';
	import CopyField from './CopyField.svelte';
	import { difficultyLabel } from './formatting';

	interface Props {
		levelId: string;
		difficulties: DifficultySummary[];
		/** Which one is chosen on the page; its plays come first. */
		chosenIndex: number;
		pageUrl: string;
		embedCode: string;
		/** Missing where no clips can be made of the level's plays. */
		onclip?: (place: ChartPlace, difficultyIndex: number) => void;
	}

	interface SharedPlay {
		place: ChartPlace;
		difficultyIndex: number;
	}

	let { levelId, difficulties, chosenIndex, pageUrl, embedCode, onclip }: Props = $props();

	const playsShown = 3;
	let isOpen = $state(false);
	let plays = $state.raw<SharedPlay[]>([]);

	/** One's own play first, then the best ones. */
	function playsIn({ own, places }: ChartBoard): ChartPlace[] {
		const others = places.filter(({ playId }) => playId !== own?.playId);
		return [own, ...others].filter(
			(place): place is ChartPlace => place !== undefined && place.hasReplay
		);
	}

	async function playsOf(difficultyIndex: number): Promise<SharedPlay[]> {
		const { characteristic, name } = difficulties[difficultyIndex];
		const query = new URLSearchParams({
			characteristic,
			difficulty: name,
			scope: 'everyone',
			page: '0'
		});
		const response = await fetch(`/api/levels/${levelId}/leaderboard?${query}`);
		if (!response.ok) return [];
		const board = (await response.json()) as ChartBoard;
		return playsIn(board).map((place) => ({ place, difficultyIndex }));
	}

	async function loadPlays(): Promise<void> {
		const others = difficulties.map((_, index) => index).filter((index) => index !== chosenIndex);
		const found = await Promise.all([chosenIndex, ...others].map(playsOf));
		plays = found.flat().slice(0, playsShown);
	}

	function open(): void {
		isOpen = true;
		plays = [];
	}

	let mayMakeClips = $derived(onclip !== undefined);

	// Whether clips can be made may only be known after the window was opened
	$effect(() => {
		if (!isOpen || !mayMakeClips) return;
		loadPlays().catch((failure: unknown) => console.warn('No plays to share', failure));
	});

	function makeClip({ place, difficultyIndex }: SharedPlay): void {
		isOpen = false;
		onclip?.(place, difficultyIndex);
	}
</script>

<Button variant="secondary" class="max-sm:*:px-3" onclick={open}>
	<ShareNetworkIcon weight="bold" class="size-6" aria-hidden="true" />
	Share
</Button>
<Dialog bind:open={isOpen} title="Share">
	<div class="flex flex-col gap-5">
		<CopyField label="Link" text={pageUrl} copyLabel="Copy link" />
		{#if plays.length > 0}
			<section aria-labelledby="clips-heading">
				<h3 id="clips-heading" class="mb-1.5 text-sm font-semibold">Video of a play</h3>
				<ul class="flex flex-col gap-1.5">
					{#each plays as play (play.place.playId)}
						<li>
							<button
								type="button"
								class="press flex w-full cursor-pointer items-center gap-3 rounded-md bg-white/6 px-3 py-2 text-left hover:bg-hand-right/20"
								onclick={() => makeClip(play)}
							>
								<FilmStripIcon weight="bold" class="size-5 text-hand-right" aria-hidden="true" />
								<span class="min-w-0 flex-1 truncate">{play.place.playerName}</span>
								<span class="text-sm text-muted">
									{difficultyLabel(difficulties[play.difficultyIndex].name)}
								</span>
								<span class="menu-text text-xl tabular-nums">
									{formatPercent(play.place.accuracy)}
								</span>
							</button>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
		<CopyField label="Embed code" text={embedCode} copyLabel="Copy code" />
	</div>
</Dialog>
