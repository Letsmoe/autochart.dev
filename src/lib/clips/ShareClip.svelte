<!-- @component The button for a clip of the watched play. It is missing where this browser cannot make one. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/index.ts';
	import type { PreviewContent } from '#lib/preview/content.ts';
	import type { WatchedPlay } from '#lib/shared/rankings/boards.ts';
	import { creditLine, creditText, type ClipRights } from '#lib/shared/clips/clipRights.ts';
	import type { Recording } from '#lib/shared/rankings/recording.ts';
	import { clipFormat, type ClipFormat } from './encoding';

	interface Props {
		levelId: string;
		rights: ClipRights;
		content: PreviewContent;
		song: Uint8Array;
		recording: Recording;
		place: WatchedPlay;
		difficulty: string;
		onopen: () => void;
		/** Opens the window by itself once the play is there. */
		opensAtOnce?: boolean;
	}

	let {
		levelId,
		rights,
		content,
		song,
		recording,
		place,
		difficulty,
		onopen,
		opensAtOnce = false
	}: Props = $props();

	let format = $state.raw<ClipFormat>();
	let isOpen = $state(false);

	function open(): void {
		onopen();
		isOpen = true;
	}

	function creditFor(): string {
		if (!rights.needsAttribution) return '';
		const address = new URL(resolve(`levels/${levelId}`), location.origin);
		return creditText(rights, address.href);
	}

	function material() {
		const { title, artist } = rights;
		const texts = {
			title,
			artist,
			difficulty,
			playerName: place.playerName,
			credit: creditLine(rights)
		};
		const result = { score: place.score, accuracy: place.accuracy };
		return { content, song, recording, result, texts };
	}

	onMount(() => {
		clipFormat().then(
			(found) => {
				format = found;
				if (found && opensAtOnce) open();
			},
			(failure: unknown) => console.warn('This browser cannot make clips', failure)
		);
	});
</script>

{#if format !== undefined}
	<Button size="small" onclick={open}>Share clip</Button>
	{#if isOpen}
		{#await import('./ShareClipDialog.svelte') then module}
			<module.default
				material={material()}
				{format}
				credit={creditFor()}
				fileName="autochart-{levelId}.mp4"
				onclose={() => (isOpen = false)}
			/>
		{/await}
	{/if}
{/if}
