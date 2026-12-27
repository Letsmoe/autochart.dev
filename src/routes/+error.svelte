<!-- @component Errors outside of the site's own pages, above all addresses that do not exist. -->
<script lang="ts">
	import { page } from '$app/state';
	import AccountCard from '#lib/components/site/AccountCard.svelte';
	import SiteFooter from '#lib/components/site/SiteFooter.svelte';
	import { Button } from '#lib/components/ui/index.ts';

	let title = $derived.by(() => {
		if (page.status === 404) return 'Nothing here';
		return 'That went wrong';
	});
</script>

<div class="flex h-dvh flex-col overflow-clip">
	<main class="page-content flex flex-col px-4">
		<AccountCard {title} intro="{page.status}: {page.error?.message}">
			<Button href="/">Back to the menu</Button>
		</AccountCard>
	</main>
	<SiteFooter />
</div>
