<!-- @component The error page, with the status and message and a way back to the menu. -->
<script lang="ts">
	import { page } from '$app/state';
	import AccountCard from '#lib/components/site/AccountCard.svelte';
	import { Button } from '#lib/components/ui/index.ts';

	let title = $derived.by(() => {
		if (page.status === 404) return 'Nothing here';
		return 'That went wrong';
	});
</script>

<AccountCard {title} intro="{page.status}: {page.error?.message}">
	<Button href="/">Back to the menu</Button>
</AccountCard>
