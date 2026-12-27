<!--
	@component Chooses a stage by its picture.

	A group of radio buttons, so keys, forms and screen readers treat it as one choice. The pictures are made by
	`tools/stage-pictures/render.mjs`.
-->
<script lang="ts" module>
	export interface StageChoice {
		value: string;
		label: string;
		/** Names the picture; a choice without one is no particular stage. */
		environmentName?: string;
	}

	const pictures = import.meta.glob<string>('../../assets/stages/*.webp', {
		eager: true,
		query: '?no-inline',
		import: 'default'
	});

	function pictureOf(environmentName: string | undefined): string | undefined {
		return pictures[`../../assets/stages/${environmentName}.webp`];
	}
</script>

<script lang="ts">
	import CheckIcon from 'phosphor-svelte/lib/CheckIcon';

	interface Props {
		label: string;
		choices: StageChoice[];
		value?: string;
	}

	let { label, choices, value = $bindable('') }: Props = $props();

	const groupName = $props.id();
	let search = $state('');

	let found = $derived.by(() => {
		const wanted = search.trim().toLowerCase();
		return choices
			.filter((choice) => choice.label.toLowerCase().includes(wanted))
			.map((choice) => ({ ...choice, picture: pictureOf(choice.environmentName) }));
	});

	/** Scrolls the list, and only the list, to the chosen stage. */
	function showChosen(list: HTMLElement): void {
		const chosen = list.querySelector<HTMLElement>('[data-chosen]');
		if (chosen === null) {
			return;
		}
		list.scrollTop = chosen.offsetTop - (list.clientHeight - chosen.offsetHeight) / 2;
	}
</script>

<!-- No fieldset: what is in one does not shrink with it, and the list could not be scrolled to its end -->
<div
	role="radiogroup"
	aria-labelledby="{groupName}-label"
	class="flex min-h-0 min-w-0 flex-col gap-1.5"
>
	<p id="{groupName}-label" class="mb-1.5 text-sm font-semibold">{label}</p>
	<input
		type="search"
		class="control py-1.5 text-sm"
		placeholder="Search stages"
		aria-label="Search stages"
		bind:value={search}
	/>
	<div
		class="relative grid max-h-[var(--list-height,21rem)] grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2 overflow-y-auto rounded-lg bg-night/50 p-2"
		{@attach showChosen}
	>
		{#each found as choice (choice.value)}
			<label class="choice glow press" data-chosen={choice.value === value ? true : undefined}>
				<input
					type="radio"
					class="sr-only"
					name={groupName}
					value={choice.value}
					bind:group={value}
				/>
				{#if choice.picture}
					<img
						src={choice.picture}
						alt=""
						width="320"
						height="180"
						loading="lazy"
						decoding="async"
					/>
				{:else}
					<span class="no-picture menu-text" aria-hidden="true">?</span>
				{/if}
				<span class="px-2 py-1 text-xs leading-tight font-semibold">{choice.label}</span>
				<span class="check" aria-hidden="true"><CheckIcon weight="bold" /></span>
			</label>
		{:else}
			<p class="col-span-full text-sm text-muted">No stage by that name.</p>
		{/each}
	</div>
</div>

<style>
	.choice {
		display: flex;
		cursor: pointer;
		flex-direction: column;
		border: 2px solid var(--color-line);
		border-radius: 0.6rem;
		background-color: var(--color-night);
		color: var(--color-muted);
	}

	.choice:hover {
		color: var(--color-ink);
	}

	.choice:has(:focus-visible) {
		outline: 2px solid var(--color-hand-right);
		outline-offset: 2px;
	}

	.choice:has(:checked) {
		border-color: var(--neon-pink);
		background-color: color-mix(in srgb, var(--neon-pink) 24%, var(--color-night));
		box-shadow: 0 0 14px -3px var(--neon-pink);
		color: white;
	}

	img,
	.no-picture {
		aspect-ratio: 16 / 9;
		width: 100%;
		height: auto;
		border-radius: 0.45rem 0.45rem 0 0;
	}

	.no-picture {
		display: grid;
		place-items: center;
		background: linear-gradient(120deg, rgb(255 45 142 / 0.45), rgb(31 208 255 / 0.45));
		color: white;
		font-size: 2.2rem;
	}

	.check {
		position: absolute;
		top: 0.25rem;
		right: 0.25rem;
		display: none;
		width: 1.25rem;
		height: 1.25rem;
		place-items: center;
		border-radius: 50%;
		background-color: var(--neon-pink);
		color: white;
		font-size: 0.75rem;
	}

	.choice:has(:checked) .check {
		display: grid;
	}
</style>
