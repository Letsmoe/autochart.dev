<!-- @component Google's banner at the top right, for visitors who signed in through Google before. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { offerGoogleBanner } from './googleBanner';
	import { nextAddress } from './nextAddress';

	let { clientId }: { clientId: string } = $props();

	function showSignedIn(): void {
		if (['/sign-in', '/sign-up'].includes(page.url.pathname)) {
			location.assign(nextAddress(page.url.searchParams));
			return;
		}
		location.reload();
	}

	onMount(() => offerGoogleBanner(clientId, showSignedIn));
</script>
