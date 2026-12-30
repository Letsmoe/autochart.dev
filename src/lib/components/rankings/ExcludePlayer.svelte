<!-- @component Takes a player out of all rankings, after asking for the reason. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button, Dialog, Field } from '#lib/components/ui/index.ts';

	interface Props {
		playerId: string;
		playerName: string;
		action: string;
	}

	let { playerId, playerName, action }: Props = $props();

	let isOpen = $state(false);

	function closeAfterwards() {
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			isOpen = false;
		};
	}
</script>

<Button variant="ghost" size="small" onclick={() => (isOpen = true)}>Exclude</Button>
{#if isOpen}
	<Dialog bind:open={isOpen} title="Exclude {playerName}?">
		<form method="post" {action} class="flex flex-col gap-4" {@attach enhance(closeAfterwards)}>
			<input type="hidden" name="targetId" value={playerId} />
			<p class="text-sm text-muted">
				All their plays leave every leaderboard. You can readmit them.
			</p>
			<Field label="Reason, for the log" name="note" maxlength={1000} required />
			<Button type="submit" variant="danger" size="small" class="self-end">
				Exclude from all rankings
			</Button>
		</form>
	</Dialog>
{/if}
