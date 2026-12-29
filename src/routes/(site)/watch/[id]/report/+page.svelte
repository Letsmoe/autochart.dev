<!-- @component Reporting an unfinished level, or a comment on it, to the moderators. -->
<script lang="ts">
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import ReportForm from '#lib/components/site/ReportForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<PageTitle title="Report a level" back="/watch/{data.level.id}" />
<ReportForm
	kind="openLevel"
	subject={data.level}
	about={data.about}
	turnstileSiteKey={data.turnstileSiteKey}
	result={form}
/>
