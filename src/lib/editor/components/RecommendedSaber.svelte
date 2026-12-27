<!-- @component The saber the mapper recommends for the level. Players choose for themselves. -->
<script lang="ts">
	import SaberPicker from '#lib/components/sabers/SaberPicker.svelte';
	import SaberPicture from '#lib/components/sabers/SaberPicture.svelte';
	import { saberOf, withSaber, type SaberChoice } from '#lib/elements/levelData.ts';
	import { ownSabers } from '#lib/sabers/ownSabers.ts';
	import { publishedSaberTitle } from '#lib/sabers/saberCatalogue.svelte.ts';
	import type { EditorState } from '../editorState.svelte';

	let { editor }: { editor: EditorState } = $props();

	const unknownTitle = 'A published saber';

	let saber = $derived(saberOf(editor.level));
	let colors = $derived({
		left: editor.content.colors.saberLeft,
		right: editor.content.colors.saberRight
	});
	let choosing = $state(false);
	let title = $state('');

	$effect(() => {
		if (saber === undefined) {
			title = '';
			return;
		}
		const { source, id } = saber;
		if (source === 'own') {
			title = ownSabers.find((design) => design.id === id)?.title || '';
			return;
		}
		let gone = false;
		publishedSaberTitle(id).then(
			(found) => {
				if (!gone) title = found || title || unknownTitle;
			},
			() => {
				if (!gone) title = title || unknownTitle;
			}
		);
		return () => (gone = true);
	});

	function recommend(choice: SaberChoice | undefined, chosenTitle: string): void {
		title = chosenTitle;
		editor.setLevel(withSaber(editor.level, choice));
	}
</script>

<section class="flex flex-col gap-1.5" aria-label="Recommended saber">
	<h3 class="text-sm font-semibold">Recommended saber</h3>
	<button
		type="button"
		class="glow flex cursor-pointer items-center gap-3 overflow-hidden rounded-lg border border-line bg-night/60 text-left hover:border-hand-right"
		onclick={() => (choosing = true)}
	>
		<span class="w-32 shrink-0">
			{#if saber}
				<SaberPicture {saber} {colors} />
			{:else}
				<span class="menu-text grid aspect-[18/11] place-items-center text-3xl text-muted">–</span>
			{/if}
		</span>
		<span class="min-w-0 pr-3">
			<span class="menu-text block truncate text-xl">{saber ? title : 'None'}</span>
			<span class="text-sm text-hand-right">{saber ? 'Change' : 'Choose a saber'}</span>
		</span>
	</button>
	<p class="text-sm text-muted">Players see it as a suggestion and choose for themselves.</p>
</section>

<SaberPicker bind:open={choosing} chosen={saber} {colors} onchoose={recommend} />
