<!-- @component The footer with the links to the legal pages and, if they exist, to the feedback form and the donation page. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import DonationLink from './DonationLink.svelte';

	let { donationUrl, class: extraClass }: { donationUrl?: string; class?: string } = $props();
</script>

<!-- Full loads out of the editor, or the other pages would keep its isolation headers -->
<footer
	class={['shrink-0 border-t border-white/8 bg-night/80 text-xs sm:text-sm', extraClass]}
	data-sveltekit-reload={page.url.pathname === '/editor'}
>
	<div
		class="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-6 gap-y-1 px-4 py-2 small:justify-center small:gap-y-2 small:py-3"
	>
		<p class="small:order-last">
			<span class="max-sm:hidden">Levels made by players.</span>
			Not affiliated with Beat Games.
		</p>
		{#if donationUrl}
			<DonationLink href={donationUrl} />
		{/if}
		{#if page.data.takesFeedback}
			<a href={resolve('feedback')} class="font-semibold">Ideas or problems?</a>
		{/if}
		<nav
			aria-label="Legal"
			class="flex flex-wrap gap-x-3 gap-y-1 not-small:ml-auto sm:gap-x-4 small:justify-center"
		>
			<a href={resolve('legal/imprint')}>Impressum</a>
			<a href={resolve('legal/terms')}>Terms</a>
			<a href={resolve('legal/privacy')}>Privacy</a>
			<a href={resolve('legal/copyright')}>Copyright</a>
			<a href={resolve('takedowns/new')}>Copyright notice</a>
		</nav>
	</div>
</footer>
