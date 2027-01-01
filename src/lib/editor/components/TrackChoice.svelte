<!-- @component The button to leave lighting tracks out of the timeline. -->
<script lang="ts">
	import EyeIcon from 'phosphor-svelte/lib/EyeIcon';
	import EyeSlashIcon from 'phosphor-svelte/lib/EyeSlashIcon';
	import { Button, Checkbox } from '#lib/components/ui/index.ts';
	import type { EditorState } from '../editorState.svelte';
	import BarPopover from './bar/BarPopover.svelte';

	let { editor }: { editor: EditorState } = $props();

	let isAnyHidden = $derived(editor.shownTracks.length < editor.tracks.length);
</script>

<BarPopover label="Shown lights" icon={isAnyHidden ? EyeSlashIcon : EyeIcon}>
	<div class="flex flex-col gap-1.5 text-sm">
		{#each editor.tracks as track (track.name)}
			<label
				class="flex items-center gap-2"
				onpointerenter={() => (editor.hoveredTrack = track)}
				onpointerleave={() => (editor.hoveredTrack = undefined)}
			>
				<Checkbox
					checked={!editor.hiddenTracks.has(track.name)}
					oncheckedchange={() => editor.toggleTrack(track.name)}
				/>
				{track.name}
			</label>
		{/each}
	</div>
	<Button
		size="small"
		variant="secondary"
		disabled={!isAnyHidden}
		onclick={() => (editor.hiddenTracks = new Set())}
	>
		Show all
	</Button>
</BarPopover>
