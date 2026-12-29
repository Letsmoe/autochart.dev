<!-- @component What a chat or social network shows for a link to a level's page. -->
<script lang="ts">
	interface Props {
		title: string;
		mapperName: string;
		pageUrl: string;
		/** Empty for a level without a cover. */
		coverUrl: string;
		oEmbedUrl: string;
	}

	let { title, mapperName, pageUrl, coverUrl, oEmbedUrl }: Props = $props();

	let description = $derived(`by ${mapperName}`);
</script>

<svelte:head>
	<meta name="theme-color" content="#0a6fd0" />
	<meta name="description" content={description} />
	<meta property="og:site_name" content="AutoChart" />
	<meta property="og:type" content="website" />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:url" content={pageUrl} />
	<meta name="twitter:card" content="summary" />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={description} />
	{#if coverUrl}
		<meta property="og:image" content={coverUrl} />
		<meta name="twitter:image" content={coverUrl} />
	{/if}
	<link rel="alternate" type="application/json+oembed" href={oEmbedUrl} {title} />
</svelte:head>
