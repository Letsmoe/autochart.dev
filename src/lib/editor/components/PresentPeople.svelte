<!-- @component Who else has the level open, each in their colour. A click goes to where they are. -->
<script lang="ts">
	import { timeText } from '#lib/preview/levelChoice.ts';
	import { idIfShared } from '#lib/sharing/chosen.ts';
	import type { PresentPerson } from '#lib/shared/liveEditing.ts';
	import type { EditorState } from '../editorState.svelte';
	import { colorOf } from '../presence';

	interface Props {
		editor: EditorState;
	}

	let { editor }: Props = $props();

	let others = $derived.by(() => {
		if (editor.sharing === undefined) return [];
		return editor.sharing.others;
	});

	function goTo({ difficultyId, seconds }: PresentPerson): void {
		const { difficulties } = editor.level;
		const index = difficulties.findIndex((other) => idIfShared(other) === difficultyId);
		if (index < 0 || seconds === undefined) return;
		if (difficulties[index] !== editor.difficulty) {
			editor.difficultyIndex = index;
			editor.selection = new Set();
		}
		editor.playback.seek(seconds);
	}
</script>

{#if others.length > 0}
	<ul class="flex items-center gap-1" aria-label="Also here">
		{#each others as person (person.client)}
			<li>
				<button
					type="button"
					class="glow press menu-text grid size-7 cursor-pointer place-items-center rounded-full pt-0.5 text-base text-night"
					style:background-color={colorOf(person)}
					title="{person.name}, {timeText(person.seconds || 0)}"
					aria-label="Go to {person.name}"
					onclick={() => goTo(person)}
				>
					{[...person.name][0].toUpperCase()}
				</button>
			</li>
		{/each}
	</ul>
{/if}
