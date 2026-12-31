<!-- @component The levels somebody is working on, as covers to go on with: those of the account and of this browser. -->
<script lang="ts">
	import CloudIcon from 'phosphor-svelte/lib/CloudIcon';
	import DesktopIcon from 'phosphor-svelte/lib/DesktopIcon';
	import PlayIcon from 'phosphor-svelte/lib/PlayIcon';
	import TrashIcon from 'phosphor-svelte/lib/TrashIcon';
	import UsersIcon from 'phosphor-svelte/lib/UsersIcon';
	import { onMount, type Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import CoverArt from '#lib/components/site/CoverArt.svelte';
	import { difficultyLabel, formatAge } from '#lib/components/site/formatting.ts';
	import { Button, Dialog, showToast } from '#lib/components/ui/index.ts';
	import {
		deleteProgress,
		listProgress,
		pushUnsent,
		releaseCovers,
		type ListedLevel
	} from '../draftSync';
	import { removePerson } from '../sharingRequests';

	interface Props {
		title: string;
		/** In place of the levels if there are none. Without it, nothing is shown then. */
		empty?: Snippet;
		/** More parameters for the editor's address. */
		linkSuffix?: string;
		class?: string;
	}

	let { title, empty, linkSuffix = '', class: extraClass }: Props = $props();

	const headingId = $props.id();

	let levels = $state.raw<ListedLevel[]>();
	let toDelete = $state.raw<ListedLevel>();
	let confirming = $state(false);
	let accountId = '';
	let isGone = false;

	async function refresh(): Promise<string> {
		const list = await listProgress();
		releaseCovers(levels || []);
		levels = list.levels;
		accountId = list.accountId;
		if (isGone) releaseCovers(list.levels);
		return list.accountId;
	}

	async function load(): Promise<void> {
		const accountId = await refresh();
		if (await pushUnsent(accountId)) await refresh();
	}

	function showFailure(failure: unknown): void {
		showToast((failure as Error).message, 'error');
	}

	onMount(() => {
		load().catch((failure: unknown) => {
			if (levels === undefined) levels = [];
			showFailure(failure);
		});
		return () => {
			isGone = true;
			releaseCovers(levels || []);
		};
	});

	function nameOf(level: ListedLevel): string {
		return level.songName || 'Untitled';
	}

	function notesOf(level: ListedLevel): number {
		return level.difficulties.reduce((total, difficulty) => total + difficulty.notes, 0);
	}

	function placeOf(level: ListedLevel): string {
		if (level.ownerName) return `Shared by ${level.ownerName}`;
		if (level.inAccount) return 'In your account';
		return 'Only in this browser';
	}

	function askToDelete(level: ListedLevel): void {
		toDelete = level;
		confirming = true;
	}

	async function confirmDeletion(): Promise<void> {
		if (toDelete === undefined) return;
		confirming = false;
		try {
			if (toDelete.ownerName) {
				await removePerson(toDelete.id, accountId);
			} else {
				await deleteProgress(toDelete.id);
			}
			await refresh();
		} catch (failure) {
			showFailure(failure);
		}
	}
</script>

{#if levels === undefined || levels.length > 0 || empty}
	<section class={['panel', extraClass]} aria-labelledby={headingId}>
		<h2 id={headingId} class="mb-3 text-2xl">{title}</h2>
		{#if levels === undefined}
			<div class="covers" role="status" aria-label="Loading">
				<div class="waiting"></div>
				<div class="waiting"></div>
				<div class="waiting"></div>
			</div>
		{:else if levels.length === 0}
			{@render empty?.()}
		{:else}
			<ul class="covers">
				{#each levels as level (level.id)}
					<li class="group/card relative">
						{@render card(level)}
						<button type="button" class="remove" onclick={() => askToDelete(level)}>
							<TrashIcon weight="bold" class="size-4" aria-hidden="true" />
							<span class="sr-only">
								{level.ownerName ? 'Leave' : 'Delete'}
								{nameOf(level)}
							</span>
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}

{#snippet card(level: ListedLevel)}
	<!-- A full load, since the editor needs headers of its own -->
	<a
		href="{resolve('/editor')}?draft={level.id}{linkSuffix}"
		class="card glow"
		data-sveltekit-reload
	>
		<CoverArt {level} class="picture size-full" />
		<span class="shade" aria-hidden="true"></span>
		<span class="place" title={placeOf(level)}>
			{#if level.ownerName}
				<UsersIcon weight="bold" class="size-4" aria-hidden="true" />
			{:else if level.inAccount}
				<CloudIcon weight="bold" class="size-4" aria-hidden="true" />
			{:else}
				<DesktopIcon weight="bold" class="size-4" aria-hidden="true" />
			{/if}
			<span class="sr-only">{placeOf(level)}</span>
		</span>
		<span class="names">
			<span class="menu-text block truncate pt-1 pr-1 text-2xl">{nameOf(level)}</span>
			<span class="block truncate text-sm text-white/75">
				{level.songAuthorName || 'Unknown artist'}
			</span>
			<span class="mt-2 flex flex-wrap gap-1">
				{#each level.difficulties as difficulty (`${difficulty.characteristic}/${difficulty.name}`)}
					<span class="difficulty" data-difficulty={difficulty.name}>
						{difficultyLabel(difficulty.name)}
					</span>
				{/each}
			</span>
			<span class="mt-2 flex justify-between gap-2 text-xs text-white/70 tabular-nums">
				<span>{notesOf(level).toLocaleString('en')} notes</span>
				<span>{formatAge(new Date(level.editedAt).toISOString())}</span>
			</span>
			{#if !level.hasSong}
				<span class="mt-1 block text-xs text-warning">You will be asked for the song</span>
			{/if}
		</span>
		<span class="continue menu-text" aria-hidden="true">
			<span class="button">
				<PlayIcon weight="fill" class="size-5" />
				Continue
			</span>
		</span>
	</a>
{/snippet}

<Dialog
	bind:open={confirming}
	title={toDelete?.ownerName ? 'Leave this level?' : 'Delete this unfinished level?'}
>
	<p class="text-muted">
		{#if toDelete?.ownerName}
			“{nameOf(toDelete)}” stays with {toDelete.ownerName}.
		{:else if toDelete}
			“{nameOf(toDelete)}” is removed for good.
			{#if toDelete.publishedId}The published level stays as it is.{/if}
		{/if}
	</p>
	{#snippet actions()}
		<Button variant="secondary" onclick={() => (confirming = false)}>Keep it</Button>
		<Button variant="danger" onclick={confirmDeletion}>
			{toDelete?.ownerName ? 'Leave' : 'Delete'}
		</Button>
	{/snippet}
</Dialog>

<style>
	/* As many as fit, but never more than four in a row */
	.covers {
		--gap: 1rem;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(max(9.5rem, (100% - 3 * var(--gap)) / 4), 1fr));
		gap: var(--gap);
	}

	.card,
	.waiting {
		position: relative;
		display: block;
		aspect-ratio: 4 / 5;
		border-radius: 0.9rem;
	}

	.card {
		color: white;
		text-decoration: none;
		box-shadow: 0 18px 40px -18px rgb(0 0 0 / 0.9);
	}

	.waiting {
		background: linear-gradient(160deg, rgb(255 45 142 / 0.14), rgb(31 208 255 / 0.14));
		animation: wait 1.4s ease-in-out infinite alternate;
	}

	@keyframes wait {
		to {
			opacity: 0.45;
		}
	}

	.card > :global(.picture) {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		aspect-ratio: auto;
		object-fit: cover;
	}

	.shade {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background: linear-gradient(transparent 15%, rgb(4 8 20 / 0.72) 52%, rgb(4 8 20 / 0.95));
		box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.12);
	}

	/* The logo's colours along the lower edge */
	.shade::after {
		content: '';
		position: absolute;
		inset: auto 0.9rem 0;
		height: 2px;
		background: linear-gradient(90deg, var(--neon-pink), var(--neon-cyan));
	}

	.names {
		position: absolute;
		inset: auto 0 0;
		padding: 0.85rem;
	}

	.place,
	.remove {
		position: absolute;
		top: 0.6rem;
		display: grid;
		width: 2rem;
		height: 2rem;
		place-items: center;
		border-radius: 999px;
		background-color: rgb(4 8 20 / 0.7);
	}

	.place {
		left: 0.6rem;
	}

	.remove {
		right: 0.6rem;
		z-index: 2;
		cursor: pointer;
		transition:
			background-color 150ms,
			opacity 150ms;
	}

	.remove:hover {
		background-color: var(--color-hand-left-strong);
	}

	/* Darkens the whole card, so that the button stands out on any cover */
	.continue {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		border-radius: inherit;
		background-color: rgb(4 8 20 / 0.78);
		opacity: 0;
		transition: opacity 160ms;
	}

	.button {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		border-radius: 999px;
		background-color: rgb(10 111 208);
		padding: 0.5rem 1.1rem 0.4rem 0.9rem;
		font-size: 1.35rem;
		translate: 0 0.4rem;
		transition: translate 220ms var(--spring);
	}

	.card:is(:hover, :focus-visible) > .continue {
		opacity: 1;
	}

	.card:is(:hover, :focus-visible) .button {
		translate: 0 0;
	}

	.difficulty {
		border-radius: 0.3rem;
		background-color: color-mix(in srgb, var(--level-color) 26%, transparent);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--level-color) 65%, transparent);
		padding: 0.05rem 0.4rem;
		font-size: 0.7rem;
		font-weight: 600;
	}

	/* Out of the way until the card is pointed at; always there without a mouse */
	@media (hover: hover) {
		.remove {
			opacity: 0;
		}

		li:is(:hover, :focus-within) > .remove {
			opacity: 1;
		}
	}
</style>
