<!-- @component The title of a page over a beam of light, with the way back to its left. -->
<script lang="ts">
	import CaretLeftIcon from 'phosphor-svelte/lib/CaretLeftIcon';

	interface Props {
		title: string;
		intro?: string;
		/** Address of the page above this one. The editor gets a full load, since it needs headers of its own. */
		back?: string;
	}

	let { title, intro, back = '/' }: Props = $props();
</script>

<svelte:head>
	<title>{title} · AutoChart</title>
</svelte:head>

<div class="title-beam mb-5 flex shrink-0 items-center gap-3 pb-3">
	<!-- eslint-disable svelte/no-navigation-without-resolve -- callers pass the address -->
	<a
		href={back}
		aria-label="Back"
		data-sveltekit-reload={back.startsWith('/editor')}
		class="grid size-10 shrink-0 place-items-center rounded-full bg-raised/80 transition hover:bg-hand-right hover:text-night"
	>
		<CaretLeftIcon weight="bold" class="size-5" aria-hidden="true" />
	</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
	<h1 class="min-w-0 truncate pt-1 pr-2 text-4xl sm:text-5xl">{title}</h1>
</div>
{#if intro}
	<p class="panel reading mb-5 w-fit max-w-2xl shrink-0 px-5 py-3">{intro}</p>
{/if}
