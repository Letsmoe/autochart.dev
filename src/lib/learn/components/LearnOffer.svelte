<!-- @component A large way to the lessons for those who haven't begun them, gone for good once dismissed. -->
<script lang="ts">
	import GraduationCapIcon from 'phosphor-svelte/lib/GraduationCapIcon';
	import XIcon from 'phosphor-svelte/lib/XIcon';
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import MenuTile from '#lib/menu/MenuTile.svelte';
	import { dismissOffer, isOffered } from '../progress.ts';

	let isShown = $state(false);

	onMount(() => {
		isShown = isOffered(localStorage);
	});

	function dismiss(): void {
		dismissOffer(localStorage);
		isShown = false;
	}
</script>

{#if isShown}
	<aside class="relative mb-5 shrink-0" aria-label="Lessons">
		<MenuTile
			icon={GraduationCapIcon}
			href={resolve('/(site)/learn')}
			label="New to mapping? Learn it here"
			color="blue"
			small
			class="h-24! w-full max-sm:h-20!"
			data-sveltekit-reload
		/>
		<button
			type="button"
			aria-label="Dismiss"
			title="Dismiss"
			class="absolute top-2 right-2 grid size-8 cursor-pointer place-items-center rounded-full bg-night/40 text-white hover:bg-night/80"
			onclick={dismiss}
		>
			<XIcon weight="bold" class="size-4" aria-hidden="true" />
		</button>
	</aside>
{/if}
