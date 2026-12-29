<!-- @component Asks somebody who followed an invite link whether they want to join. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button, Dialog, showToast } from '#lib/components/ui/index.ts';
	import type { Invitation } from '#lib/shared/liveEditing.ts';
	import { acceptInvitation } from '../sharingRequests';

	interface Props {
		token: string;
		/** Undefined if it is not valid. */
		invitation: Invitation | undefined;
	}

	let { token, invitation }: Props = $props();

	let open = $state(true);
	let isJoining = $state(false);

	async function join(): Promise<void> {
		isJoining = true;
		try {
			const id = await acceptInvitation(token);
			window.location.assign(`${resolve('/editor')}?draft=${id}`);
		} catch (failure) {
			isJoining = false;
			showToast((failure as Error).message, 'error');
		}
	}
</script>

{#if invitation}
	<Dialog bind:open title="Edit together">
		<p>
			{invitation.ownerName} invites you to edit “{invitation.songName || 'Untitled'}”. The others
			see your name and where you are in the song.
		</p>
		{#snippet actions()}
			<Button variant="secondary" onclick={() => (open = false)}>Not now</Button>
			<Button disabled={isJoining} onclick={join}>Join</Button>
		{/snippet}
	</Dialog>
{:else}
	<Dialog bind:open title="Edit together">
		<p>This invitation is no longer valid.</p>
		{#snippet actions()}
			<Button onclick={() => (open = false)}>OK</Button>
		{/snippet}
	</Dialog>
{/if}
