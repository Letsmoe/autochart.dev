<!-- @component Every decision of moderators and every step of the takedown process. -->
<script lang="ts">
	import ActivityList from '#lib/components/admin/ActivityList.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<PageTitle title="Log" back="/admin" />
<div class="fills grid grid-cols-1">
	<div class="panel scroll-box"><ActivityList activities={data.activities} /></div>
</div>
