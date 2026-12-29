<!-- @component The frame of every page: global styles, favicon, toasts and usage statistics. -->
<script lang="ts">
	import './layout.css';
	import { afterNavigate } from '$app/navigation';
	import { startAnalytics, trackPage } from '#lib/analytics/analytics.ts';
	import favicon from '#lib/assets/favicon.svg';
	import touchIcon from '#lib/assets/touchIcon.png';
	import { Toaster } from '#lib/components/ui/index.ts';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();

	/** Searching or turning a page of results is not another visit. */
	afterNavigate(({ from, to }) => {
		// Frames on other websites are not counted
		if (to?.route.id?.startsWith('/embed/')) return;
		startAnalytics(data.posthogKey);
		if (to !== null && from?.url.pathname !== to.url.pathname) {
			trackPage(to.route.id);
		}
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<link rel="apple-touch-icon" href={touchIcon} />
</svelte:head>

{@render children()}
<Toaster />
