<!-- @component Opens a friend's Discord account, from where one can write to them. -->
<script lang="ts">
	import DiscordLogoIcon from 'phosphor-svelte/lib/DiscordLogoIcon';
	import { Button } from '#lib/components/ui/index.ts';
	import type { DiscordAccount } from '#lib/shared/friends.ts';

	let { account, name }: { account: DiscordAccount; name: string } = $props();
</script>

<Button
	size="small"
	variant="secondary"
	href="https://discord.com/users/{account.id}"
	target="_blank"
	rel="noopener noreferrer"
	title="@{account.username}"
	aria-label="Message {name} on Discord"
>
	<DiscordLogoIcon weight="fill" class="size-5" aria-hidden="true" />
	Message
</Button>
