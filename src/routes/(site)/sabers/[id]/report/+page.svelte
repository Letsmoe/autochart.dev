<!-- @component Reporting a saber to the moderators. -->
<script lang="ts">
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import ReportForm from '#lib/components/site/ReportForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<PageTitle title="Report a saber" back="/sabers/{data.subject.id}" />
<ReportForm
	kind="saber"
	subject={data.subject}
	turnstileSiteKey={data.turnstileSiteKey}
	result={form}
/>
