<!-- @component Reporting a shared pattern to the moderators. -->
<script lang="ts">
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import ReportForm from '#lib/components/site/ReportForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<PageTitle title="Report a pattern" back="/patterns/{data.subject.id}" />
<ReportForm
	kind="pattern"
	subject={data.subject}
	turnstileSiteKey={data.turnstileSiteKey}
	result={form}
/>
