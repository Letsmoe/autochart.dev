<!-- @component The players who are out of the rankings, in a window, with the way back in. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { formatDate } from '#lib/components/site/formatting.ts';
	import { Button, Dialog, Field } from '#lib/components/ui/index.ts';

	interface Props {
		players: { id: string; name: string; excludedAt: string }[];
		readmitAction: string;
	}

	let { players, readmitAction }: Props = $props();

	let isOpen = $state(false);
</script>

<Button variant="ghost" size="small" onclick={() => (isOpen = true)}>
	Excluded ({players.length})
</Button>
{#if isOpen}
	<Dialog bind:open={isOpen} title="Excluded players">
		<ul class="flex max-h-[60dvh] flex-col gap-4 overflow-y-auto">
			{#each players as player (player.id)}
				<li class="flex flex-wrap items-end justify-between gap-3">
					<span>
						<a href={resolve(`users/${player.id}`)}>{player.name}</a>
						<span class="text-sm text-muted">· since {formatDate(player.excludedAt)} UTC</span>
					</span>
					<form
						method="post"
						action={readmitAction}
						class="flex flex-wrap items-end gap-3"
						{@attach enhance()}
					>
						<input type="hidden" name="targetId" value={player.id} />
						<Field label="Reason, for the log" name="note" maxlength={1000} required />
						<Button type="submit" variant="secondary" size="small">Readmit</Button>
					</form>
				</li>
			{:else}
				<li class="text-muted">Nobody is excluded.</li>
			{/each}
		</ul>
	</Dialog>
{/if}
