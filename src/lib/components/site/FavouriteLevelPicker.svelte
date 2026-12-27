<!--
	@component Chooses the favourite level among all public ones. Without a search, the account's own are offered.
-->
<script lang="ts">
	import { Button } from '#lib/components/ui/index.ts';
	import type { LevelOption } from '#lib/shared/profiles.ts';

	interface Props {
		chosen: LevelOption | undefined;
		own: LevelOption[];
		onchoose: (level: LevelOption | undefined) => void;
	}

	interface FoundLevel {
		id: string;
		title: string;
		mapper: string;
		coverUrl: string;
	}

	let { chosen, own, onchoose }: Props = $props();

	const fieldId = $props.id();
	const typingPauseMilliseconds = 250;

	let text = $state('');
	let found = $state.raw<LevelOption[]>([]);
	let message = $state('');
	let typing: ReturnType<typeof setTimeout> | undefined;
	/** Answers to earlier requests come too late. */
	let request = 0;

	let offered = $derived.by(() => {
		if (text.trim()) return found;
		return own;
	});

	function optionOf({ id, title, mapper, coverUrl }: FoundLevel): LevelOption {
		return { id, title, ownerName: mapper, coverAddress: coverUrl };
	}

	async function search(): Promise<void> {
		const current = ++request;
		const parameters = new URLSearchParams({ query: text.trim(), sort: 'recommended' });
		const response = await fetch(`/api/v1/levels?${parameters}`);
		if (!response.ok) throw new Error('The search failed.');
		const { levels } = (await response.json()) as { levels: FoundLevel[] };
		if (current !== request) return;
		found = levels.map(optionOf);
		message = '';
		if (found.length === 0) message = 'No public level by that name.';
	}

	function type(): void {
		clearTimeout(typing);
		message = '';
		found = [];
		if (!text.trim()) return;
		typing = setTimeout(() => {
			search().catch(() => (message = 'The levels could not be loaded.'));
		}, typingPauseMilliseconds);
	}
</script>

<div class="flex min-h-0 flex-col gap-2">
	<label for={fieldId} class="text-sm font-semibold">Favourite level</label>
	{#if chosen}
		<div class="flex items-center justify-between gap-2 rounded-lg bg-night/50 p-2">
			<p class="min-w-0 truncate" data-testid="chosen-level">
				<strong>{chosen.title}</strong>
				<span class="text-muted">by {chosen.ownerName}</span>
			</p>
			<Button variant="ghost" size="small" onclick={() => onchoose(undefined)}>Clear</Button>
		</div>
	{/if}
	<input
		id={fieldId}
		type="search"
		class="control py-1.5 text-sm"
		placeholder="Search all public levels"
		autocomplete="off"
		bind:value={text}
		oninput={type}
	/>
	<ul class="flex max-h-44 flex-col gap-1 overflow-y-auto" aria-label="Levels to choose from">
		{#each offered as level (level.id)}
			<li>
				<button
					type="button"
					class={[
						'flex w-full cursor-pointer items-center gap-2 rounded-md p-1 text-left',
						level.id === chosen?.id && 'lit',
						level.id !== chosen?.id && 'hover:bg-hand-right/15'
					]}
					aria-pressed={level.id === chosen?.id}
					onclick={() => onchoose(level)}
				>
					{#if level.coverAddress}
						<img src={level.coverAddress} alt="" class="size-9 shrink-0 rounded" loading="lazy" />
					{:else}
						<span class="size-9 shrink-0 rounded bg-raised"></span>
					{/if}
					<span class="min-w-0 truncate text-sm">
						<strong>{level.title}</strong>
						<span class="text-muted">by {level.ownerName}</span>
					</span>
				</button>
			</li>
		{/each}
	</ul>
	{#if message}
		<p class="text-sm text-muted" role="status">{message}</p>
	{/if}
</div>
