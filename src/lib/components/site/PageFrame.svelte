<!--
	@component The window around a page: the header on top, the footer at the bottom, and the page between them.

	Only what is between them scrolls. Where there is room (`fit:` in `layout.css`), pages with `.fills` do not
	scroll as a whole either, but each `.scroll-box` in them does. In small windows (`small:`) the footer is at the
	end of the page instead and scrolls with it.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ProfileBadge } from '#lib/shared/profiles.ts';
	import { afterNavigate } from '$app/navigation';
	import { applyScrollPositions } from './scrollPositions';
	import SiteFooter from './SiteFooter.svelte';
	import SiteHeader from './SiteHeader.svelte';

	interface Props {
		user: { id: string; name: string; role: string } | undefined;
		userBadge: ProfileBadge;
		unreadCount?: number;
		requestCount?: number;
		donationUrl: string | undefined;
		children: Snippet;
	}

	let { user, userBadge, unreadCount, requestCount, donationUrl, children }: Props = $props();

	/** Going back is up to the layout's `snapshot`, and an address with a `#` leads to its own place. */
	afterNavigate(({ type, to }) => {
		if (type === 'enter' || type === 'popstate' || to?.url.hash) return;
		applyScrollPositions([]);
	});
</script>

<div class="relative flex h-dvh flex-col overflow-clip print:h-auto print:overflow-visible">
	<a href="#content" class="sr-only focus:not-sr-only focus:p-3">Skip to content</a>
	<SiteHeader {user} {userBadge} {unreadCount} {requestCount} />
	<div id="content" tabindex="-1" class="page-content small:flex small:flex-col">
		<main
			class="mx-auto flex min-h-full w-full max-w-7xl flex-col px-4 py-4 fit:h-full small:min-h-0 small:flex-[1_0_auto]"
		>
			{@render children()}
		</main>
		<SiteFooter {donationUrl} class="hidden small:block" />
	</div>
	<SiteFooter {donationUrl} class="small:hidden" />
</div>
