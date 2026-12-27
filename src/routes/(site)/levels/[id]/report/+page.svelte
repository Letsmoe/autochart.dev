<!-- @component Reporting a level to the moderators. -->
<script lang="ts">
	import { page } from '$app/state';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import ReportForm from '#lib/components/site/ReportForm.svelte';
	import { reportDetailsLength } from '#lib/shared/catalogue.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	/** What exactly the report is about, such as a comment, from the link that led here. */
	let about = $derived((page.url.searchParams.get('about') || '').slice(0, reportDetailsLength));
</script>

<PageTitle title="Report a level" back="/levels/{data.level.id}" />
<ReportForm
	kind="level"
	subject={data.level}
	{about}
	turnstileSiteKey={data.turnstileSiteKey}
	result={form}
/>
