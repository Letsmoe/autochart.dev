<!-- @component The level's difficulties: their settings, adding, removing and generating again. -->
<script lang="ts">
	import { Button, Field, Select, Slider, showToast } from '#lib/components/ui/index.ts';
	import { requestedDensity, type Difficulty, type Level } from '#lib/level/index.ts';
	import { labelOf, songOf } from '#lib/preview/levelChoice.ts';
	import {
		addDifficulty,
		addGeneratedDifficulties,
		missingNames,
		removeDifficulty,
		type GeneratedDifficulties,
		type Part
	} from '../difficulties';
	import {
		densityAt,
		densityLabel,
		densityOf,
		densityPosition,
		densityScale,
		difficultiesIn
	} from '#lib/generation/density.ts';
	import type { EditorState } from '../editorState.svelte';
	import { generateDifficulties } from '../generate';
	import type { Rewriting } from '../rewriting.svelte';
	import type { GenerationTask } from '../task.svelte';
	import DifficultyChoice from './DifficultyChoice.svelte';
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

	let source = $state('generate');
	/** Undefined until something is chosen, so that one that is missing is on to begin with. */
	let chosenDensities = $state.raw<Record<string, number>>();
	let part = $state('everything');
	let scope = $state('whole');

	/** What was chosen for generating again, by the difficulty's name. */
	let againDensities = $state.raw<Partial<Record<string, number>>>({});
	let againDensity = $derived(againDensities[editor.difficulty.name]);
	let againPosition = $derived.by(() => {
		const { name } = editor.difficulty;
		const density = againDensity || requestedDensity(editor.difficulty) || densityOf(name);
		return densityPosition(name, density);
	});

	let missing = $derived(missingNames(editor.level));
	/** A level has each difficulty once, so those that it has by now do not count. */
	let densities = $derived.by(() => {
		const wanted = chosenDensities;
		if (wanted === undefined) {
			return Object.fromEntries(missing.slice(0, 1).map((name) => [name, densityOf(name)]));
		}
		return Object.fromEntries(Object.entries(wanted).filter(([name]) => missing.includes(name)));
	});
	let chosen = $derived(difficultiesIn(densities));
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

	function add(): void {
		if (source === 'generate') {
			void generate();
			return;
		}
		const names = chosen;
		chosenDensities = undefined;
		let copied: Difficulty | undefined;
		if (source !== 'empty') {
			copied = editor.level.difficulties[Number(source)];
		}
		const level = names.reduce((next, name) => addDifficulty(next, name, copied), editor.level);
		editor.setLevel(level);
		show(names[0]);
	}

	async function generate(): Promise<void> {
		const before = editor.level;
		const model = editor.difficulty;
		const environmentName = editor.content.environmentName;
		const wanted = { densities, amounts: { ...rewriting.amounts } };
		chosenDensities = undefined;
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

	function chooseAgainDensity(position: number): void {
		const { name } = editor.difficulty;
		againDensities = { ...againDensities, [name]: densityAt(name, position) };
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
		let density: number | undefined;
		if (part !== 'lights') {
			density = againDensity;
		}
		await rewriting.rewrite({ part: part as Part, span, density });
	}

	/** A span that nothing was chosen for gets as many notes as there are around it. */
	function againLabel(position: number): string {
		if (scope === 'span' && againDensity === undefined) return 'Like around it';
		return densityLabel(position);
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
	<p class="text-sm text-muted">
		The speed is how fast notes fly at the player. A higher offset lets them appear earlier.
	</p>
	{#if editor.level.difficulties.length > 1}
		<Button size="small" variant="danger" onclick={remove}>
			Remove {labelOf(editor.difficulty)}
		</Button>
	{/if}

	<fieldset class="flex flex-col gap-2 border-t border-line pt-3">
		<legend class="font-semibold">Generated notes</legend>
		<ExtraSliders bind:amounts={rewriting.amounts} />
		<p class="text-sm text-muted">Easy and Normal have no multi-slices.</p>
	</fieldset>

	{#if missing.length > 0 || adding.running || adding.error}
		<fieldset class="flex flex-col gap-2 border-t border-line pt-3">
			<legend class="font-semibold">Add difficulties</legend>
			{#if adding.progress}
				<GenerationProgress progress={adding.progress} oncancel={() => adding.cancel()} />
			{:else if missing.length > 0}
				<Select label="Start with" options={sourceOptions} bind:value={source} />
				<DifficultyChoice
					bind:densities={() => densities, (chosenNow) => (chosenDensities = chosenNow)}
					available={missing}
					withDensity={source === 'generate'}
				/>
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
		{#if part !== 'lights'}
			<Slider
				label="Notes"
				{...densityScale}
				format={againLabel}
				bind:value={() => againPosition, chooseAgainDensity}
			/>
		{/if}
		{#if rewriting.progress}
			<GenerationProgress progress={rewriting.progress} oncancel={() => rewriting.cancel()} />
		{:else}
			<Button size="small" disabled={adding.running} onclick={generateAgain}>Generate again</Button>
		{/if}
	</fieldset>
</div>
