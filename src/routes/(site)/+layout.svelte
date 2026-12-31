<!-- @component Header, footer, room backdrop and katana around every page except the editor. -->
<script lang="ts">
	import { page } from '$app/state';
	import BadgeMoment from '#lib/components/badges/BadgeMoment.svelte';
	import GoogleBanner from '#lib/components/site/GoogleBanner.svelte';
	import PageFrame from '#lib/components/site/PageFrame.svelte';
	import {
		applyScrollPositions,
		readScrollPositions
	} from '#lib/components/site/scrollPositions.ts';
	import MenuBackdrop from '#lib/menu/MenuBackdrop.svelte';
	import Katana from '#lib/slicing/Katana.svelte';
	import type { LayoutProps, Snapshot } from './$types';

	let { children, data }: LayoutProps = $props();

	/** Each part of the site has its own corner of the room, in radians. */
	const turns: Record<string, number> = { browse: 0.16, levels: 0.24, publish: -0.2, admin: 0.1 };
	const accountTurn = -0.16;

	let section = $derived(page.url.pathname.split('/')[1]);
	let turn = $derived.by(() => {
		if (section === '') return 0;
		return turns[section] || accountTurn;
	});

	export const snapshot: Snapshot<number[]> = {
		capture: readScrollPositions,
		restore: applyScrollPositions
	};
</script>

<!-- A profile's own stage takes the room's place -->
{#if !page.data.stageEnvironment}
	<MenuBackdrop {turn} sign={section === ''} />
{/if}
<PageFrame
	user={data.user}
	userBadge={data.userBadge}
	unreadCount={data.unreadCount}
	requestCount={data.requestCount}
	donationUrl={data.donationUrl}
>
	{@render children()}
</PageFrame>
<Katana />
{#if data.user}
	<BadgeMoment userId={data.user.id} />
{/if}
{#if data.googleClientId && !data.user}
	<GoogleBanner clientId={data.googleClientId} />
{/if}
