<!-- @component A link to the operator's page for donations. Nothing is loaded from there before it is followed. -->
<script lang="ts">
	import HeartIcon from 'phosphor-svelte/lib/HeartIcon';

	let { href }: { href: string } = $props();
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- another site, from the server's settings -->
<a
	{href}
	rel="external noopener"
	target="_blank"
	class="menu-text glow glow-pink press inline-flex items-center gap-2 rounded-full border border-hand-left/50 bg-hand-left/15 px-3 pt-1 pb-0.5 text-lg text-ink no-underline hover:bg-hand-left/30"
>
	<HeartIcon weight="fill" class="size-4 -translate-y-px text-hand-left" aria-hidden="true" />
	Support the site
</a>
<!-- eslint-enable svelte/no-navigation-without-resolve -->
