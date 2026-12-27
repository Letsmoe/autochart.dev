<!-- @component Who made a level's song, where it is from and why it may be shared here. -->
<script lang="ts">
	import { songLicences, type SongLicenceId } from '#lib/shared/songLicences.ts';

	interface Props {
		level: {
			songName: string;
			songAuthorName: string;
			songLicence: SongLicenceId;
			songSource: string;
		};
	}

	let { level }: Props = $props();

	let licence = $derived(songLicences[level.songLicence]);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- links to other sites -->
<section class="panel flex flex-col gap-1.5 text-sm" aria-label="Song credits">
	<p class="break-words">
		<strong>{level.songName}</strong>
		{#if level.songAuthorName}by {level.songAuthorName}{/if}
	</p>
	{#if licence.name}
		<p>
			Shared under
			<a href={licence.address} class="text-link" rel="license external">{licence.name}</a>.
			<span class="text-muted">It may have been cut or converted for this level.</span>
		</p>
	{:else if level.songLicence === 'own'}
		<p class="text-muted">The uploader made this song.</p>
	{:else}
		<p class="text-muted">Shared with the permission of its rights holder.</p>
	{/if}
	{#if level.songSource}
		<p>
			<a href={level.songSource} class="text-link" rel="nofollow ugc external">Where it is from</a>
		</p>
	{/if}
</section>
