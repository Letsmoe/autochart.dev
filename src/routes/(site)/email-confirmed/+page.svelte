<!-- @component Where the link of the confirmation mail ends. -->
<script lang="ts">
	import { page } from '$app/state';
	import AccountCard from '#lib/components/site/AccountCard.svelte';
	import { nextAddress, withNext } from '#lib/components/site/nextAddress.ts';
	import Notice from '#lib/components/site/Notice.svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let failed = $derived(page.url.searchParams.has('error'));
	let next = $derived(nextAddress(page.url.searchParams));
</script>

<AccountCard title="Mail address">
	{#if failed}
		<Notice kind="error">
			This link does not work any more. Sign in to have a new one sent to you.
		</Notice>
	{:else}
		<Notice kind="success">Your mail address is confirmed.</Notice>
	{/if}
	<div class="mt-5">
		{#if !data.user}
			<Button href={withNext('/sign-in', page.url.searchParams)}>Sign in</Button>
		{:else if next === '/'}
			<Button href="/browse">Browse levels</Button>
		{:else}
			<Button href={next}>Back to where you were</Button>
		{/if}
	</div>
</AccountCard>
