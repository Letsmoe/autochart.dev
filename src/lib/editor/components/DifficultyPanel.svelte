<!-- @component The level's difficulties: their settings, adding, removing and generating again. -->
<script lang="ts">
	import { Button, Field, Select, Slider, showToast } from '#lib/components/ui/index.ts';
	import {
		isRotating,
		requestedDensity,
		sharesTempo,
		type Difficulty,
		type Level
	} from '#lib/level/index.ts';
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
	import { addTurnedVersion, generateTurns, turnableDifficulty } from '../turnedVersion';
	import DifficultyChoice from './DifficultyChoice.svelte';
	import ExtraSliders from './ExtraSliders.svelte';
	import GenerationProgress from './GenerationProgress.svelte';
	import PanelSection from './PanelSection.svelte';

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

	/** Those that turn the player are not generated from the song, but from a finished difficulty. */
	const kindOptions = [
		{ value: 'Standard', label: 'Standard' },
		{ value: '360Degree', label: '360°' },
		{ value: '90Degree', label: '90°' }
	];

	/** What keeps its notes in a version that turns the player. */
	let turnable = $derived(turnableDifficulty(editor.level, editor.difficulty));
	let turnedKinds = $derived.by(() => {
		const source = turnable;
		if (source === undefined) return [];
		return kindOptions
			.filter((option) => isRotating({ characteristic: option.value }))
			.filter((option) => missingNames(editor.level, option.value).includes(source.name));
	});

	let kind = $state('Standard');
	let chosenSource = $state('generate');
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

	let isBusy = $derived(adding.running || rewriting.running);
	let isGenerating = $derived(!isRotating({ characteristic: kind }));
	let source = $derived.by(() => {
		if (chosenSource === 'generate' && !isGenerating) return 'empty';
		return chosenSource;
	});
	let missing = $derived(missingNames(editor.level, kind));
	let isAnyMissing = $derived(
		kindOptions.some(({ value }) => missingNames(editor.level, value).length > 0)
	);
	/** A level has each difficulty once, so those that it has by now do not count. */
	let densities = $derived.by(() => {
		const wanted = chosenDensities;
		if (wanted === undefined) {
			return Object.fromEntries(missing.slice(0, 1).map((name) => [name, densityOf(name)]));
		}
		return Object.fromEntries(Object.entries(wanted).filter(([name]) => missing.includes(name)));
	});
	let chosen = $derived(difficultiesIn(densities));
	let addLabel = $derived.by(() => {
		const names = chosen.map((name) => name.replace('Plus', '+')).join(', ');
		if (source === 'generate') return `Generate ${names}`.trim();
		return `Add ${names}`.trim();
	});
	let sourceOptions = $derived([
		...[{ value: 'generate', label: 'From the song' }].filter(() => isGenerating),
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

	function show(name: string, characteristic = 'Standard'): void {
		editor.difficultyIndex = editor.level.difficulties.findIndex(
			(difficulty) => difficulty.name === name && difficulty.characteristic === characteristic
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
		const level = names.reduce(
			(next, name) => addDifficulty(next, name, copied, kind),
			editor.level
		);
		editor.setLevel(level);
		show(names[0], kind);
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

	async function turnPlayer(source: Difficulty, characteristic: string): Promise<void> {
		const before = editor.level;
		const turns = await adding.run((hooks) => generateTurns(before, source, characteristic, hooks));
		if (turns === undefined || !isSameSong(before)) {
			return;
		}
		const level = addTurnedVersion(editor.level, source, characteristic, turns);
		if (level === editor.level) {
			adding.error = 'The level has this version by now, so the result was not used.';
			return;
		}
		showToast('The new version is added. Undo takes it back.', 'info');
		change(before, level, () => show(source.name, characteristic));
	}

	/** One step of undo. What is new is only shown if nothing was edited since `before`. */
	function change(before: Level, level: Level, showNew: () => void): void {
		const untouched = editor.level === before;
		const current = editor.difficulty;
		editor.setLevel(level);
		if (untouched) {
			showNew();
			return;
		}
		editor.difficultyIndex = level.difficulties.indexOf(current);
	}

	function isSameSong(before: Level): boolean {
		if (songOf(editor.level) === songOf(before)) {
			return true;
		}
		adding.error = 'The song was changed while generating, so the result was not used.';
		return false;
	}

	/** Adds beside whatever was edited while generating, in one step of undo. */
	function takeIn(before: Level, generated: GeneratedDifficulties): void {
		if (!isSameSong(before)) {
			return;
		}
		const level = addGeneratedDifficulties(editor.level, generated, editor.difficulty);
		if (level === editor.level) {
			adding.error = 'The level has these difficulties by now, so the result was not used.';
			return;
		}
		showToast('The new difficulties are added. Undo takes them back.', 'info');
		change(before, level, () => show(generated.names[0]));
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

	let hasJumpSpeeds = $derived(
		editor.level.difficulties.some(({ beatmap }) => beatmap.jumpSpeedEvents.length > 0)
	);

	/** A span that nothing was chosen for gets as many notes as there are around it. */
	function againLabel(position: number): string {
		if (scope === 'span' && againDensity === undefined) return 'Like around it';
		return densityLabel(position);
	}
</script>

<div class="flex flex-col gap-3">
	<div class="flex min-h-9 items-center justify-between gap-2">
		<h3 class="menu-text text-lg">{labelOf(editor.difficulty)}</h3>
		{#if editor.level.difficulties.length > 1}
			<Button
				size="small"
				variant="ghost"
				aria-label="Remove {labelOf(editor.difficulty)}"
				onclick={remove}
			>
				Remove
			</Button>
		{/if}
	</div>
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
		A higher offset lets notes appear earlier. Right-click the timeline to change the speed in
		mid-song.
	</p>
	{#if hasJumpSpeeds}
		<p class="text-sm text-muted">
			{#if sharesTempo(editor.level)}
				The speed changes in this level need Beat Saber 1.40 or newer.
			{:else}
				The game leaves out the speed changes while the difficulties have different tempos.
			{/if}
		</p>
	{/if}
	{#if adding.progress}
		<GenerationProgress progress={adding.progress} oncancel={() => adding.cancel()} />
	{:else if rewriting.progress}
		<GenerationProgress progress={rewriting.progress} oncancel={() => rewriting.cancel()} />
	{/if}
	{#if adding.error}
		<p class="text-sm text-hand-left" role="alert">{adding.error}</p>
	{/if}

	<div>
		<PanelSection id="generate-again" title="Generate {labelOf(editor.difficulty)} again">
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
			<Button size="small" disabled={isBusy} onclick={generateAgain}>Generate again</Button>
		</PanelSection>
		{#if turnable && turnedKinds.length > 0}
			<PanelSection id="turned-version" title="360° or 90° version" isBeta>
				<p class="text-sm text-muted">
					A model adds turns to the notes of {labelOf(turnable)}. Try them out in the game.
				</p>
				<div class="flex gap-2">
					{#each turnedKinds as { value, label } (value)}
						<Button
							size="small"
							disabled={isBusy}
							onclick={() => turnable && turnPlayer(turnable, value)}
						>
							Make {label}
						</Button>
					{/each}
				</div>
			</PanelSection>
		{/if}
	</div>

	<h3 class="menu-text text-lg">Whole level</h3>
	<div>
		{#if isAnyMissing}
			<PanelSection id="add-difficulties" title="Add difficulties">
				<DifficultyChoice
					title="Which ones"
					bind:densities={() => densities, (chosenNow) => (chosenDensities = chosenNow)}
					available={missing}
					withDensity={source === 'generate'}
				/>
				<div class="grid grid-cols-[2fr_3fr] gap-2">
					<Select label="Kind" options={kindOptions} bind:value={kind} />
					<Select
						label="Notes"
						options={sourceOptions}
						bind:value={() => source, (next) => (chosenSource = next)}
					/>
				</div>
				<Button size="small" disabled={chosen.length === 0 || isBusy} onclick={add}>
					{addLabel}
				</Button>
			</PanelSection>
		{/if}
		<PanelSection id="generated-notes" title="Arcs and chains">
			<ExtraSliders bind:amounts={rewriting.amounts} />
			<p class="text-sm text-muted">
				Counts for everything you generate. Easy and Normal have no multi-slices.
			</p>
		</PanelSection>
	</div>
</div>
