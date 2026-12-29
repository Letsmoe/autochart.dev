<!-- @component A playlist: its picture and texts, what to do with it, and its levels in order. -->
<script lang="ts">
	import CaretDownIcon from 'phosphor-svelte/lib/CaretDownIcon';
	import CaretUpIcon from 'phosphor-svelte/lib/CaretUpIcon';
	import CheckIcon from 'phosphor-svelte/lib/CheckIcon';
	import VirtualRealityIcon from 'phosphor-svelte/lib/VirtualRealityIcon';
	import XIcon from 'phosphor-svelte/lib/XIcon';
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import LevelRow from '#lib/components/site/LevelRow.svelte';
	import ModerationButtons from '#lib/components/site/ModerationButtons.svelte';
	import Notice from '#lib/components/site/Notice.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import PlaylistCovers from '#lib/components/site/PlaylistCovers.svelte';
	import PlaylistDialog from '#lib/components/site/PlaylistDialog.svelte';
	import { inviteToJoin, send } from '#lib/components/site/siteRequest.ts';
	import { Button, Dialog, showToast } from '#lib/components/ui/index.ts';
	import { visibilityLabels, type PlaylistEntry } from '#lib/shared/playlists.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let playlist = $derived(data.playlist);
	let path = $derived(`/api/playlists/${playlist.id}`);
	let editing = $state(false);
	let deleting = $state(false);
	let busy = $state(false);

	const rowButton =
		'grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-muted hover:bg-raised hover:text-ink disabled:cursor-default disabled:opacity-30 max-sm:size-7';

	async function change(request: () => Promise<Response | undefined>): Promise<void> {
		busy = true;
		if (await request()) await invalidateAll();
		busy = false;
	}

	function move({ levelId }: PlaylistEntry, offset: number): Promise<void> {
		return change(() => send('POST', `${path}/levels/${levelId}`, { offset }));
	}

	function removeLevel({ levelId }: PlaylistEntry): Promise<void> {
		return change(() => send('DELETE', `${path}/levels/${levelId}`));
	}

	async function toggleHeadset(): Promise<void> {
		if (!data.user) {
			inviteToJoin('Join to play it on your headset.');
			return;
		}
		if (data.onHeadset) {
			await change(() => send('DELETE', `${path}/headset`));
			return;
		}
		await change(async () => {
			const sent = await send('PUT', `${path}/headset`);
			if (sent) showToast('On your headset the next time you play.', 'success');
			return sent;
		});
	}

	async function remove(): Promise<void> {
		if (!(await send('DELETE', path))) return;
		await goto(resolve('playlists?show=mine'), { refreshAll: true });
	}
</script>

<PageTitle title={playlist.title} back="/playlists" />

{#if playlist.moderation !== 'visible'}
	<div class="mb-4">
		<Notice kind="warning">A moderator set this playlist to “{playlist.moderation}”.</Notice>
	</div>
{/if}
{#if form && 'message' in form}
	<div class="mb-4"><Notice kind="error">{form.message}</Notice></div>
{/if}

<div
	class="room fills grid grid-cols-1 items-start gap-5 [--eye-height:35%] [--lean:8deg] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] fit:pb-6"
>
	<div class="lean-left scroll-box flex flex-col gap-4">
		<section class="panel flex flex-col gap-3" aria-label="About this playlist">
			<PlaylistCovers
				{playlist}
				class="mx-auto w-full max-w-64 rounded-xl shadow-[0_20px_60px_-15px_rgb(255_45_142/0.6)]"
			/>
			<p class="menu-text text-xl text-muted">
				by
				<a href={resolve(`users/${playlist.ownerId}`)} class="text-link">{playlist.ownerName}</a>
				{#if data.isOwner}· {visibilityLabels[playlist.visibility]}{/if}
			</p>
			{#if playlist.description}
				<p class="break-words whitespace-pre-line">{playlist.description}</p>
			{/if}
			{#if data.user && !data.hasHeadset}
				<Button href="/headset" variant="secondary">Link a headset</Button>
			{:else}
				<Button disabled={busy} aria-pressed={data.onHeadset} onclick={toggleHeadset}>
					{#if data.onHeadset}
						<CheckIcon weight="bold" class="size-5" aria-hidden="true" />
						On your headset
					{:else}
						<VirtualRealityIcon weight="bold" class="size-5" aria-hidden="true" />
						Send to headset
					{/if}
				</Button>
			{/if}
			<div class="flex flex-wrap justify-end gap-2">
				{#if data.isOwner}
					<Button variant="secondary" size="small" onclick={() => (editing = true)}>Edit</Button>
					<Button variant="ghost" size="small" onclick={() => (deleting = true)}>Delete</Button>
				{:else}
					<Button href="/playlists/{playlist.id}/report" variant="ghost" size="small">
						Report
					</Button>
				{/if}
			</div>
		</section>
		{#if data.mayModerate}
			<section class="panel" aria-labelledby="moderate-heading">
				<h2 id="moderate-heading" class="mb-3 text-lg">Moderate</h2>
				<ModerationButtons state={playlist.moderation} action="?/moderate" kind="playlist" />
			</section>
		{/if}
	</div>

	<ol aria-label="Levels" class="lean-right panel scroll-box flex flex-col gap-1 p-2!">
		{#each data.entries as entry, index (entry.levelId)}
			<li class="flex items-center gap-2">
				<span
					class="menu-text w-8 shrink-0 text-center text-2xl text-muted tabular-nums max-sm:hidden"
				>
					{index + 1}
				</span>
				<div class="min-w-0 flex-1">
					{#if entry.level}
						<LevelRow level={entry.level} />
					{:else}
						<p class="flex h-14 items-center rounded-md bg-raised/40 px-3 text-muted">
							Not available
						</p>
					{/if}
				</div>
				{#if data.isOwner}
					<div class="flex shrink-0">
						<button
							type="button"
							class={rowButton}
							aria-label="Move up"
							disabled={busy || index === 0}
							onclick={() => move(entry, -1)}
						>
							<CaretUpIcon weight="bold" aria-hidden="true" />
						</button>
						<button
							type="button"
							class={rowButton}
							aria-label="Move down"
							disabled={busy || index === data.entries.length - 1}
							onclick={() => move(entry, 1)}
						>
							<CaretDownIcon weight="bold" aria-hidden="true" />
						</button>
						<button
							type="button"
							class={rowButton}
							aria-label="Remove"
							disabled={busy}
							onclick={() => removeLevel(entry)}
						>
							<XIcon weight="bold" aria-hidden="true" />
						</button>
					</div>
				{/if}
			</li>
		{:else}
			<li class="flex flex-col items-start gap-3 p-3">
				<p class="text-muted">No levels yet.</p>
				{#if data.isOwner}<Button href="/browse" size="small">Browse</Button>{/if}
			</li>
		{/each}
	</ol>
</div>

{#if data.isOwner}
	<PlaylistDialog bind:open={editing} {playlist} onsaved={() => invalidateAll()} />
	<Dialog bind:open={deleting} title="Delete this playlist?">
		<p>{playlist.title}</p>
		{#snippet actions()}
			<Button variant="secondary" size="small" onclick={() => (deleting = false)}>Keep</Button>
			<Button variant="danger" size="small" onclick={remove}>Delete</Button>
		{/snippet}
	</Dialog>
{/if}
