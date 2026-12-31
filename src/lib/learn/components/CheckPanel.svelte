<!-- @component Checks the learner's version and says what to change and where. -->
<script lang="ts">
	import CheckCircleIcon from 'phosphor-svelte/lib/CheckCircleIcon';
	import { Button, showToast } from '#lib/components/ui/index.ts';
	import type { EditorState } from '#lib/editor/editorState.svelte.ts';
	import type { Beatmap } from '#lib/level/index.ts';
	import { checkLesson } from '../check.ts';
	import type { Lesson } from '../lessons/lesson.ts';
	import type { Finding } from '../rules/finding.ts';
	import { beatText } from '../rules/finding.ts';

	interface Props {
		editor: EditorState;
		lesson: Lesson;
		nextHref: string;
		nextLabel: string;
		onpassed: () => void;
		onwatch: () => void;
	}

	let { editor, lesson, nextHref, nextLabel, onpassed, onwatch }: Props = $props();

	const shownFindings = 3;

	let checked = $state.raw<{ beatmap: Beatmap; findings: Finding[] }>();
	let isHinting = $state(false);
	/** Only as long as the level is the one that was checked. */
	let findings = $derived.by(() => {
		if (checked?.beatmap !== editor.difficulty.beatmap) {
			return undefined;
		}
		return checked.findings;
	});
	let passed = $derived(findings?.length === 0);

	function check(): void {
		const { beatmap } = editor.difficulty;
		const found = checkLesson(lesson, beatmap);
		checked = { beatmap, findings: found };
		editor.playback.pause();
		if (found.length === 0) {
			onpassed();
		}
	}

	/** Finer lines where the beat lies between the current ones, so the cursor can reach it. */
	function goTo(beat: number): void {
		editor.playback.pause();
		if (!Number.isInteger(beat * editor.snap)) {
			editor.snap = 4;
		}
		editor.seekBeat(beat);
		const { notes, bombs, walls, basicEvents, arcs, chains } = editor.difficulty.beatmap;
		const items = [...notes, ...bombs, ...walls, ...basicEvents, ...arcs, ...chains];
		editor.selection = new Set(items.filter((item) => Math.abs(item.beat - beat) < 0.02));
	}

	function showSolution(): void {
		editor.apply({ beatmap: lesson.solution(), selection: new Set() });
		showToast('This is one way. Undo brings yours back.', 'info');
	}

	function startOver(): void {
		editor.apply({ beatmap: lesson.start(), selection: new Set() });
	}
</script>

<section class="flex flex-col gap-2 border-t border-line pt-3" aria-label="Check">
	{#if passed}
		<p class="flex items-center gap-2 text-lg font-semibold" role="status">
			<CheckCircleIcon weight="fill" class="size-6 text-hand-right" aria-hidden="true" />
			That works.
		</p>
		<div class="flex flex-wrap gap-2">
			<Button size="small" variant="secondary" onclick={onwatch}>Watch yours</Button>
			<Button size="small" href={nextHref} data-sveltekit-reload>{nextLabel}</Button>
		</div>
	{:else}
		<div class="flex flex-wrap gap-2">
			<Button size="small" onclick={check}>Check</Button>
			<Button size="small" variant="secondary" onclick={onwatch}>Watch yours</Button>
		</div>
	{/if}
	{#if findings && findings.length > 0}
		<div role="status">
			<ul class="flex flex-col gap-1" aria-label="To change">
				{#each findings.slice(0, shownFindings) as finding (finding)}
					<li class="rounded-lg border border-warning/50 px-2 py-1 text-sm">
						{finding.message}
						{#if finding.beat !== undefined}
							<button
								type="button"
								class="cursor-pointer text-warning underline"
								onclick={() => goTo(finding.beat as number)}
							>
								Go to {beatText(finding.beat)}
							</button>
						{/if}
					</li>
				{/each}
			</ul>
			{#if findings.length > shownFindings}
				<p class="text-sm text-muted">And {findings.length - shownFindings} more.</p>
			{/if}
		</div>
	{/if}
	<div class="flex flex-wrap gap-x-3 text-sm">
		<button type="button" class="cursor-pointer underline" onclick={() => (isHinting = true)}>
			Hint
		</button>
		<button type="button" class="cursor-pointer underline" onclick={showSolution}>
			Show a solution
		</button>
		<button type="button" class="cursor-pointer underline" onclick={startOver}>Start over</button>
	</div>
	{#if isHinting}
		<p class="rounded-lg bg-raised/60 px-2 py-1 text-sm">{lesson.hint}</p>
	{/if}
</section>
