<!-- @component Linking the own Discord account, so that friends can write to it. -->
<script lang="ts">
	import DiscordLogoIcon from 'phosphor-svelte/lib/DiscordLogoIcon';
	import { invalidateAll } from '$app/navigation';
	import { send } from '#lib/components/site/siteRequest.ts';
	import { Button } from '#lib/components/ui/index.ts';
	import type { DiscordAccount } from '#lib/shared/friends.ts';

	let { account }: { account: DiscordAccount | undefined } = $props();

	async function unlink(): Promise<void> {
		if (await send('DELETE', '/api/discord')) await invalidateAll();
	}
</script>

<section class="panel flex flex-wrap items-center gap-3 p-3!" aria-labelledby="discord-heading">
	<DiscordLogoIcon weight="fill" class="ml-2 size-9 shrink-0 text-[#8b95ff]" aria-hidden="true" />
	<div class="min-w-36 flex-1">
		{#if account}
			<h2 id="discord-heading" class="truncate text-2xl">@{account.username}</h2>
			<p class="text-sm text-muted">Your friends can text you on Discord.</p>
		{:else}
			<h2 id="discord-heading" class="text-2xl">Let friends text you</h2>
			<p class="text-sm text-muted">Only friends see your Discord name.</p>
		{/if}
	</div>
	{#if account}
		<Button size="small" variant="ghost" onclick={unlink}>Unlink</Button>
	{:else}
		<Button size="small" href="/api/discord/link" data-sveltekit-reload>Link Discord</Button>
	{/if}
</section>
