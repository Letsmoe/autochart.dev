<!-- @component The level's difficulties: their settings, adding, removing and generating again. -->
<script lang="ts">
	import { Button, Field, Select, showToast } from '#lib/components/ui/index.ts';
	import type { Difficulty, Level } from '#lib/level/index.ts';
	import { labelOf, songOf } from '#lib/preview/levelChoice.ts';
	import {
		addDifficulty,
		addGeneratedDifficulties,
		missingNames,
		removeDifficulty,
		type GeneratedDifficulties,
		type Part
	} from '../difficulties';
	import type { EditorState } from '../editorState.svelte';
	import { generateDifficulties } from '../generate';
	import type { Rewriting } from '../rewriting.svelte';
	import type { GenerationTask } from '../task.svelte';
	import ExtraSliders from './ExtraSliders.svelte';
	import GenerationProgress from './GenerationProgress.svelte';

	interface Props {
		editor: EditorState;
		/** Both outlive the panel, so that generating goes on while another tab is open. */
		adding: GenerationTask;
		rewriting: Rewriting;
	}

	let { editor, adding, rewriting }: Props = $props();

	const partOptions = [
		{ value: 'notes', label: 'Notes and obstacles' },
		{ value: 'lights', label: 'Lights' },
		{ value: 'everything', label: 'Everything' }
	];
	const scopeOptions = [
		{ value: 'whole', label: 'The whole song' },
		{ value: 'span', label: 'The marked span' }
	];

	/** Undefined until the first tick, so that one is ticked to begin with. */
	let ticked = $state.raw<string[]>();
	let source = $state('generate');
	let part = $state('everything');
	let scope = $state('whole');

	let missing = $derived(missingNames(editor.level));
	let chosen = $derived.by(() => {
		const names = ticked;
		if (names === undefined) {
			return missing.slice(0, 1);
		}
		return missing.filter((name) => names.includes(name));
	});
	let sourceOptions = $derived([
		{ value: 'generate', label: 'Generated from the song' },
		{ value: 'empty', label: 'Empty' },
		...editor.level.difficulties.map((difficulty, index) => ({
			value: String(index),
			label: `Copy of ${labelOf(difficulty)}`
		}))
	]);

	function setDifficulty(change: Partial<Difficulty>, joinKey: string): void {
		const current = editor.difficulty;
		const difficulties = editor.level.difficulties.map((difficulty) => {
			if (difficulty !== current) {
				return difficulty;
			}
			return { ...difficulty, ...change };
		});
		editor.setLevel({ ...editor.level, difficulties }, joinKey);
	}

	function show(name: string): void {
		editor.difficultyIndex = editor.level.difficulties.findIndex(
			(difficulty) => difficulty.name === name && difficulty.characteristic === 'Standard'
		);
		editor.selection = new Set();
	}

	function tickName(name: string, isTicked: boolean): void {
		const others = chosen.filter((other) => other !== name);
		if (!isTicked) {
			ticked = others;
			return;
		}
		ticked = [...others, name];
	}

	function add(): void {
		const names = chosen;
		ticked = undefined;
		if (source === 'generate') {
			void generate(names);
			return;
		}
		let copied: Difficulty | undefined;
		if (source !== 'empty') {
			copied = editor.level.difficulties[Number(source)];
		}
		const level = names.reduce((next, name) => addDifficulty(next, name, copied), editor.level);
		editor.setLevel(level);
		show(names[0]);
	}

	async function generate(names: string[]): Promise<void> {
		const before = editor.level;
		const model = editor.difficulty;
		const environmentName = editor.content.environmentName;
		const wanted = { names, amounts: { ...rewriting.amounts } };
		const generated = await adding.run((hooks) =>
			generateDifficulties(before, model, wanted, environmentName, hooks)
		);
		if (generated !== undefined) {
			takeIn(before, generated);
		}
	}

	/** Adds beside whatever was edited while generating, in one step of undo. */
	function takeIn(before: Level, generated: GeneratedDifficulties): void {
		if (songOf(editor.level) !== songOf(before)) {
			adding.error = 'The song was changed while generating, so the result was not used.';
			return;
		}
		const current = editor.difficulty;
		const untouched = editor.level === before;
		const level = addGeneratedDifficulties(editor.level, generated, current);
		if (level === editor.level) {
			adding.error = 'The level has these difficulties by now, so the result was not used.';
			return;
		}
		editor.setLevel(level);
		showToast('The new difficulties are added. Undo takes them back.', 'info');
		if (untouched) {
			show(generated.names[0]);
			return;
		}
		editor.difficultyIndex = level.difficulties.indexOf(current);
	}

	function remove(): void {
		editor.setLevel(removeDifficulty(editor.level, editor.difficulty));
		editor.difficultyIndex = 0;
		editor.selection = new Set();
	}

	async function generateAgain(): Promise<void> {
		let span = undefined;
		if (scope === 'span') {
			span = editor.span;
		}
		if (scope === 'span' && span === undefined) {
			showToast('Mark a span first: hold Shift and drag over the ruler of the timeline.');
			return;
		}
		await rewriting.rewrite({ part: part as Part, span });
	}
</script>

<div class="flex flex-col gap-3">
	<div class="grid grid-cols-2 gap-2">
		<Field
			label="Note jump speed"
			type="number"
			step="0.5"
			min="1"
			max="30"
			value={editor.difficulty.noteJumpSpeed}
			onchange={(event: Event) =>
				setDifficulty(
					{ noteJumpSpeed: Number((event.currentTarget as HTMLInputElement).value) },
					'jumpSpeed'
				)}
		/>
		<Field
			label="Jump offset (beats)"
			type="number"
			step="0.1"
			value={editor.difficulty.noteJumpOffset}
			onchange={(event: Event) =>
				setDifficulty(
					{ noteJumpOffset: Number((event.currentTarget as HTMLInputElement).value) },
					'jumpOffset'
				)}
		/>
	</div>
	{#if editor.level.difficulties.length > 1}
		<Button size="small" variant="danger" onclick={remove}>
			Remove {labelOf(editor.difficulty)}
		</Button>
	{/if}

	<fieldset class="flex flex-col gap-2 border-t border-line pt-3">
		<legend class="font-semibold">Generated notes</legend>
		<ExtraSliders bind:amounts={rewriting.amounts} />
		<p class="text-sm text-muted">
			For whatever you generate from now on. Easy and Normal have no multi-slices.
		</p>
	</fieldset>

	{#if missing.length > 0 || adding.running || adding.error}
		<fieldset class="flex flex-col gap-2 border-t border-line pt-3">
			<legend class="font-semibold">Add difficulties</legend>
			{#if adding.progress}
				<GenerationProgress progress={adding.progress} oncancel={() => adding.cancel()} />
			{:else if missing.length > 0}
				<div class="flex flex-wrap gap-x-4 gap-y-1">
					{#each missing as name (name)}
						<label class="flex items-center gap-1">
							<input
								type="checkbox"
								checked={chosen.includes(name)}
								onchange={(event) => tickName(name, event.currentTarget.checked)}
							/>
							{name.replace('Plus', '+')}
						</label>
					{/each}
				</div>
				<Select label="Start with" options={sourceOptions} bind:value={source} />
				<Button size="small" disabled={chosen.length === 0 || rewriting.running} onclick={add}>
					{source === 'generate' ? 'Generate' : 'Add'}
				</Button>
			{/if}
			{#if adding.error}
				<p class="text-sm text-hand-left" role="alert">{adding.error}</p>
			{/if}
		</fieldset>
	{/if}

	<fieldset class="flex flex-col gap-2 border-t border-line pt-3">
		<legend class="font-semibold">Generate again</legend>
		<Select label="What" options={partOptions} bind:value={part} />
		<Select label="Where" options={scopeOptions} bind:value={scope} />
		{#if rewriting.progress}
			<GenerationProgress progress={rewriting.progress} oncancel={() => rewriting.cancel()} />
		{:else}
			<Button size="small" disabled={adding.running} onclick={generateAgain}>Generate again</Button>
		{/if}
		<p class="text-sm text-muted">What it replaces can be brought back with Undo.</p>
	</fieldset>
</div>
