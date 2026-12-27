<!-- @component The editor's screens outside of the workspace, in the frame of the site's other pages. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import PageFrame from '#lib/components/site/PageFrame.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import MenuBackdrop from '#lib/menu/MenuBackdrop.svelte';
	import Katana from '#lib/slicing/Katana.svelte';

	let { title, children }: { title: string; children: Snippet } = $props();
</script>

<MenuBackdrop turn={-0.2} />
<PageFrame
	user={page.data.user}
	userBadge={page.data.userBadge}
	donationUrl={page.data.donationUrl}
>
	<!-- A full load, since the other pages must not get the editor's isolation headers -->
	<div class="shrink-0" data-sveltekit-reload><PageTitle {title} /></div>
	{@render children()}
</PageFrame>
<Katana />
