<!-- @component A button that asks what to upload and leads to where that is done. -->
<script lang="ts">
	import DiscoBallIcon from 'phosphor-svelte/lib/DiscoBallIcon';
	import MusicNotesIcon from 'phosphor-svelte/lib/MusicNotesIcon';
	import ShapesIcon from 'phosphor-svelte/lib/ShapesIcon';
	import SwordIcon from 'phosphor-svelte/lib/SwordIcon';
	import { resolve } from '$app/paths';
	import { Button, Dialog } from '#lib/components/ui/index.ts';
	import MenuTile from '#lib/menu/MenuTile.svelte';

	let open = $state(false);
</script>

<Button onclick={() => (open = true)}>Upload your own</Button>

<Dialog bind:open title="What do you want to upload?">
	<nav aria-label="What to upload" class="grid grid-cols-2 gap-3">
		<MenuTile icon={SwordIcon} href={resolve('sabers/publish')} label="Saber" color="red" small />
		<MenuTile icon={ShapesIcon} href={resolve('shapes/publish')} label="Shape" color="blue" small />
		<!-- Full loads, so the editor gets its isolation headers -->
		<MenuTile
			icon={DiscoBallIcon}
			href={resolve('editor')}
			label="Stage"
			color="blue"
			small
			data-sveltekit-reload
		/>
		<MenuTile
			icon={MusicNotesIcon}
			href={resolve('editor')}
			label="Pattern"
			color="red"
			small
			data-sveltekit-reload
		/>
	</nav>
	<p class="mt-3 text-sm text-muted">Stages and patterns are made and shared in the editor.</p>
</Dialog>
