<!-- @component Songs that uploads are refused with, a way to block more, and a search by sound. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import SongCard from '#lib/components/admin/SongCard.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { Button, Field } from '#lib/components/ui/index.ts';
	import { holdsPermission } from '#lib/shared/permissions.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let linksAccounts = $derived(holdsPermission(data.user, 'accounts'));

	/** From the button on a level's row, so that only the reason is left to write. */
	let levelAddress = $derived(page.url.searchParams.get('level') || '');
	let found = $derived.by(() => {
		if (form && 'result' in form && form.result) return form.result;
		return undefined;
	});
</script>

<PageTitle title="Blocked songs" back="/admin" />

<div class="fills grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
	<div class="scroll-box flex flex-col gap-5">
		{#if found}
			<section aria-labelledby="found-heading" aria-live="polite">
				<h2 id="found-heading" class="mb-2 text-2xl break-words">
					Same recording as {found.fileName}
				</h2>
				<ul class="flex flex-col gap-3">
					{#each found.matches as song (song.hash)}
						<SongCard {song} {linksAccounts} />
					{:else}
						<li class="panel text-muted">No level on the site has this recording.</li>
					{/each}
				</ul>
			</section>
		{/if}
		<section aria-labelledby="struck-heading">
			<h2 id="struck-heading" class="mb-2 text-2xl">Uploads are refused with</h2>
			<ul class="flex flex-col gap-3">
				{#each data.songs as song (song.hash)}
					<SongCard {song} {linksAccounts} />
				{:else}
					<li class="panel text-muted">No blocked songs.</li>
				{/each}
			</ul>
		</section>
	</div>

	<div class="lean-right scroll-box flex flex-col gap-5 [--eye-height:45%] [--lean:9deg]">
		<section class="panel" aria-labelledby="block-heading">
			<h2 id="block-heading" class="mb-3 text-2xl">Block a song</h2>
			<form method="post" action="?/block" class="flex flex-col gap-4" {@attach enhance()}>
				<Field label="Address of a level with it" name="targetId" required value={levelAddress} />
				<Field label="Reason" name="note" maxlength={1000} />
				{#if holdsPermission(data.user, 'levels')}
					<label class="flex items-start gap-3 text-sm">
						<input type="checkbox" name="removeLevels" value="yes" class="mt-0.5 size-4 shrink-0" />
						<span>Also remove every level with it and mail the owners</span>
					</label>
				{/if}
				<Button type="submit" variant="danger">Block song</Button>
			</form>
		</section>
		<section class="panel" aria-labelledby="look-up-heading">
			<h2 id="look-up-heading" class="mb-3 text-2xl">Find a song by its sound</h2>
			<form
				method="post"
				action="?/lookUp"
				enctype="multipart/form-data"
				class="flex flex-col gap-4"
				{@attach enhance()}
			>
				<Field
					label="Song file"
					name="song"
					type="file"
					accept="audio/*,.egg"
					required
					hint="Up to 40 MB. The file is not kept."
				/>
				<Button type="submit" variant="secondary">Find levels</Button>
			</form>
		</section>
	</div>
</div>
