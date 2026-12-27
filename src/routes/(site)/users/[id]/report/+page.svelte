<!-- @component Reporting a profile to the moderators. -->
<script lang="ts">
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import ReportForm from '#lib/components/site/ReportForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<PageTitle title="Report a profile" back="/users/{data.player.id}" />
<ReportForm
	kind="profile"
	subject={{ id: data.player.id, title: data.player.name }}
	turnstileSiteKey={data.turnstileSiteKey}
	result={form}
/>
