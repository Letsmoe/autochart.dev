<!-- @component Making, copying and switching off the link that dares others to beat one of one's own plays. -->
<script lang="ts">
	import { page } from '$app/state';
	import { Button, Dialog, Field, showToast } from '#lib/components/ui/index.ts';
	import { send } from '#lib/components/site/siteRequest.ts';
	import type { ChartPlace } from '#lib/shared/rankings/boards.ts';
	import { scoreLinkConsentText, scoreLinkPath } from '#lib/shared/rankings/scoreLinks.ts';

	interface Props {
		/** Open while there is one. */
		play: ChartPlace | undefined;
	}

	let { play = $bindable() }: Props = $props();

	// Of the play the dialog is open for
	let code = $derived.by<string | undefined>(() => {
		void play;
		return undefined;
	});
	let address = $derived(`${page.url.origin}${scoreLinkPath(code || '')}`);

	async function makeLink() {
		if (!play) return;
		const response = await send('POST', `/api/plays/${play.playId}/link`);
		if (!response) return;
		code = ((await response.json()) as { code: string }).code;
	}

	async function copy() {
		await navigator.clipboard.writeText(address);
		showToast('Copied.', 'success');
	}

	async function switchOff() {
		const response = await send('DELETE', `/api/score-links/${code}`);
		if (!response) return;
		play = undefined;
		showToast('The link is switched off.', 'success');
	}
</script>

<Dialog bind:open={() => play !== undefined, () => (play = undefined)} title="Dare a friend">
	<p class="mb-4">{scoreLinkConsentText}</p>
	{#if code}
		<Field label="Link" value={address} readonly />
		<div class="mt-4 flex justify-between gap-2">
			<Button variant="ghost" size="small" onclick={switchOff}>Switch off</Button>
			<Button size="small" onclick={copy}>Copy</Button>
		</div>
	{:else}
		<div class="flex justify-end">
			<Button onclick={makeLink}>Make link</Button>
		</div>
	{/if}
</Dialog>
