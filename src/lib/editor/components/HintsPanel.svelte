<!-- @component Places that players will struggle with, each with a picture of it; choosing one goes there. -->
<script lang="ts">
	import { timeText } from '#lib/preview/levelChoice.ts';
	import { wholePercent } from '#lib/shared/percent.ts';
	import type { EditorState } from '../editorState.svelte';
	import { hintRules, type Hint, type HintRule, type Severity } from '../hints/hint';
	import HintPicture from './HintPicture.svelte';

	let { editor }: { editor: EditorState } = $props();

	const sections: { severity: Severity; title: string }[] = [
		{ severity: 'problem', title: 'Cannot be played' },
		{ severity: 'warning', title: 'Hard to play' },
		{ severity: 'ranking', title: 'Only for ranked levels' }
	];
	const card =
		'glow press block cursor-pointer rounded-lg border border-line px-2 py-1 text-left text-sm [--glow-color:var(--color-warning)] hover:border-warning';
	const ruleNames = Object.keys(hintRules) as HintRule[];

	let missedBy = $derived.by(() => {
		if (editor.missedHere?.isFromOthers) return 'by players';
		return 'in your plays';
	});
	let shownSections = $derived(
		sections
			.map(({ severity, title }) => ({
				title,
				groups: ruleNames
					.filter((rule) => hintRules[rule].severity === severity)
					.map((rule) => ({ rule, hints: editor.hints.filter((hint) => hint.rule === rule) }))
					.filter(({ hints }) => hints.length > 0)
			}))
			.filter(({ groups }) => groups.length > 0)
	);

	/** Selects what the hint is about, so that it stands out in the timeline too. */
	function goToHint({ beat, objects }: Hint): void {
		go(beat);
		const { notes = [], bombs = [], walls = [], chains = [] } = objects;
		editor.selection = new Set([...notes, ...bombs, ...walls, ...chains]);
		editor.selectedByHand = true;
	}

	function go(beat: number): void {
		editor.seekBeat(beat);
		editor.mode = 'notes';
	}

	function hasPicture({ objects }: Hint): boolean {
		return Object.values(objects).some((list) => list.length > 0);
	}
</script>

{#if editor.missedSpots.length > 0}
	<h3 class="menu-text mb-1 text-lg">Missed {missedBy}</h3>
	<ul class="mb-4 flex flex-col gap-1" aria-label="Missed {missedBy}">
		{#each editor.missedSpots as spot (spot.seconds)}
			<li>
				<button type="button" class={[card, 'w-full']} onclick={() => go(spot.beat)}>
					{@render place(spot.beat, `Missed ${wholePercent(spot.missShare)}% of the time`)}
				</button>
			</li>
		{/each}
	</ul>
{/if}

{#if shownSections.length === 0}
	<p class="text-sm text-muted">Nothing here is impossible to play.</p>
{/if}
{#each shownSections as section (section.title)}
	<section class="mb-5" aria-label={section.title}>
		<h3 class="menu-text mb-2 text-lg">{section.title}</h3>
		{#each section.groups as { rule, hints } (rule)}
			<details class="mb-3" open>
				<summary class="cursor-pointer text-sm font-semibold">
					{hintRules[rule].title}
					<span class="text-muted tabular-nums">({hints.length})</span>
				</summary>
				<p class="mt-1 mb-2 text-sm text-muted">{hintRules[rule].advice}</p>
				<ul class="grid grid-cols-2 gap-2" aria-label={hintRules[rule].title}>
					{#each hints as hint, index (index)}
						<li class={[!hasPicture(hint) && 'col-span-2']}>
							<button type="button" class={[card, 'size-full']} onclick={() => goToHint(hint)}>
								{#if hasPicture(hint)}
									<HintPicture {editor} objects={hint.objects} />
								{/if}
								{@render place(hint.beat, hint.message)}
							</button>
						</li>
					{/each}
				</ul>
			</details>
		{/each}
	</section>
{/each}

{#snippet place(beat: number, message: string)}
	<span class="text-warning tabular-nums">
		{timeText(editor.tempo.seconds(beat))} · beat {Math.round(beat * 100) / 100}
	</span>
	<br />
	{message}
{/snippet}
