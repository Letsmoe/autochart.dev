<!-- @component The public remixes of a level. -->
<script lang="ts">
	import { resolve } from '$app/paths';

	let { remixes }: { remixes: { id: string; title: string; ownerName: string }[] } = $props();
</script>

<section class="panel" aria-labelledby="remixes-heading">
	<h2 id="remixes-heading" class="mb-3 text-lg">Remixes</h2>
	<ul class="flex flex-col gap-2">
		{#each remixes as remix (remix.id)}
			<li class="break-words">
				<a href={resolve(`levels/${remix.id}`)} class="text-link">{remix.title}</a>
				<span class="text-sm text-muted">by {remix.ownerName}</span>
			</li>
		{/each}
	</ul>
</section>
