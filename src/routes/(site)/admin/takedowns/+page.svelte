<!-- @component Copyright notices and the objections to decisions about them. -->
<script lang="ts">
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import TakedownQueue from '#lib/components/site/TakedownQueue.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<PageTitle title="Takedowns" back="/admin" />
<div class="fills grid grid-cols-1">
	<div class="scroll-box"><TakedownQueue queue={data.queue} viewer={data.user} /></div>
</div>
