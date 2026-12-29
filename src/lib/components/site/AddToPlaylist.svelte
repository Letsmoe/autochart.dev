<!-- @component A button that puts a level into the visitor's playlists without leaving the page. -->
<script lang="ts">
	import CheckIcon from 'phosphor-svelte/lib/CheckIcon';
	import PlaylistIcon from 'phosphor-svelte/lib/PlaylistIcon';
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import { page } from '$app/state';
	import { Button, Dialog, Field, showToast } from '#lib/components/ui/index.ts';
	import { playlistLimits, type PlaylistChoice } from '#lib/shared/playlists.ts';
	import { inviteToJoin, send } from './siteRequest';

	let { levelId }: { levelId: string } = $props();

	let open = $state(false);
	let choices = $state<PlaylistChoice[]>();
	let title = $state('');
	let busy = $state(false);

	async function loadChoices(): Promise<void> {
		const response = await fetch(`/api/playlists?level=${levelId}`);
		if (!response.ok) {
			showToast('Your playlists could not be loaded.', 'error');
			open = false;
			return;
		}
		choices = (await response.json()) as PlaylistChoice[];
	}

	async function show(): Promise<void> {
		if (!page.data.user) {
			inviteToJoin('Join to make playlists.');
			return;
		}
		choices = undefined;
		open = true;
		await loadChoices();
	}

	async function toggle(choice: PlaylistChoice): Promise<void> {
		busy = true;
		const path = `/api/playlists/${choice.id}/levels/${levelId}`;
		if (choice.contains) {
			await send('DELETE', path);
		} else {
			await send('PUT', path);
		}
		await loadChoices();
		busy = false;
	}

	async function create(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		busy = true;
		const response = await send('POST', '/api/playlists', { title });
		if (response) {
			const { id } = (await response.json()) as { id: string };
			await send('PUT', `/api/playlists/${id}/levels/${levelId}`);
			title = '';
			await loadChoices();
		}
		busy = false;
	}
</script>

<Button variant="secondary" onclick={show}>
	<PlaylistIcon weight="bold" class="size-5" aria-hidden="true" />
	Add to playlist
</Button>

<Dialog bind:open title="Add to playlist">
	{#if choices}
		<ul class="flex max-h-72 flex-col gap-1 overflow-y-auto">
			{#each choices as choice (choice.id)}
				<li>
					<button
						type="button"
						class={[
							'menu-text flex w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-left text-xl',
							choice.contains ? 'lit' : 'bg-raised/50 hover:bg-hand-right/20'
						]}
						aria-pressed={choice.contains}
						disabled={busy}
						onclick={() => toggle(choice)}
					>
						{#if choice.contains}
							<CheckIcon weight="bold" class="size-5 shrink-0" aria-hidden="true" />
						{:else}
							<PlusIcon weight="bold" class="size-5 shrink-0" aria-hidden="true" />
						{/if}
						<span class="min-w-0 flex-1 truncate pt-1 pr-1">{choice.title}</span>
						<span class="text-base tabular-nums opacity-70">{choice.levelCount}</span>
					</button>
				</li>
			{/each}
		</ul>
		<form class="mt-4 flex items-end gap-2" onsubmit={create}>
			<Field
				label="New playlist"
				class="min-w-0 flex-1"
				bind:value={title}
				maxlength={playlistLimits.titleLength}
				required
			/>
			<Button type="submit" size="small" disabled={busy}>Create</Button>
		</form>
	{:else}
		<p class="text-muted">Loading…</p>
	{/if}
</Dialog>
