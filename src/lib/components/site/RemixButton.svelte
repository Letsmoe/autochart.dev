<!-- @component Opens a copy of somebody's level in the editor. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button, showToast } from '#lib/components/ui/index.ts';

	let { levelId, signedIn }: { levelId: string; signedIn: boolean } = $props();

	let isPending = $state(false);
	let signInAddress = $derived(
		`${resolve('sign-in')}?next=${encodeURIComponent(`/levels/${levelId}`)}`
	);

	async function refusalOf(response: Response): Promise<string> {
		const { message } = (await response.json()) as { message?: string };
		if (message) return message;
		return 'The level could not be copied.';
	}

	async function remix(): Promise<void> {
		isPending = true;
		const response = await fetch(`/api/levels/${levelId}/remix`, { method: 'POST' });
		if (!response.ok) {
			showToast(await refusalOf(response), 'error');
			isPending = false;
			return;
		}
		const { progressId } = (await response.json()) as { progressId: string };
		// A full load: only the editor's page gets its isolation headers
		window.location.assign(`/editor?draft=${progressId}`);
	}
</script>

{#if signedIn}
	<Button variant="secondary" class="max-sm:*:px-3" onclick={remix} disabled={isPending}>
		Remix
	</Button>
{:else}
	<Button variant="secondary" class="max-sm:*:px-3" href={signInAddress}>Remix</Button>
{/if}
