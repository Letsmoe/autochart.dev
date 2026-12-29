<!--
	@component The window around a page: the header on top, the footer at the bottom, and the page between them.

	Only what is between them scrolls. Where there is room (`fit:` in `layout.css`), pages with `.fills` do not
	scroll as a whole either, but each `.scroll-box` in them does.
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
		donationUrl: string | undefined;
		children: Snippet;
	}

	let { user, userBadge, unreadCount, donationUrl, children }: Props = $props();

	/** Going back is up to the layout's `snapshot`, and an address with a `#` leads to its own place. */
	afterNavigate(({ type, to }) => {
		if (type === 'enter' || type === 'popstate' || to?.url.hash) return;
		applyScrollPositions([]);
	});
</script>

<div class="relative flex h-dvh flex-col overflow-clip print:h-auto print:overflow-visible">
	<a href="#content" class="sr-only focus:not-sr-only focus:p-3">Skip to content</a>
	<SiteHeader {user} {userBadge} {unreadCount} />
	<main id="content" tabindex="-1" class="page-content">
		<div class="mx-auto flex min-h-full w-full max-w-7xl flex-col px-4 py-4 fit:h-full">
			{@render children()}
		</div>
	</main>
	<SiteFooter {donationUrl} />
</div>
