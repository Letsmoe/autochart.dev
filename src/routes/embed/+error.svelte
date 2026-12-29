<!-- @component Errors inside a frame on another website, whose one link leaves the frame. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
</script>

<svelte:head>
	<title>Nothing here · AutoChart</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="grid h-dvh place-content-center gap-3 p-3 text-center">
	<p role="alert">{page.error?.message}</p>
	<a href={resolve('')} target="_blank" rel="noopener" class="text-link">Go to AutoChart</a>
</main>
