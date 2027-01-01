<!-- @component The stage, the colours and the saber of the level. -->
<script lang="ts">
	import { Button, ColorField, showToast } from '#lib/components/ui/index.ts';
	import { stageInfo, stages } from '#lib/preview/stages/catalog.ts';
	import type { EditorState } from '../editorState.svelte';
	import {
		colorOfHex,
		withColors,
		withCoverColors,
		withoutColors,
		type ColorName
	} from '../stageChoice';
	import type { StageLights } from '../stageLights.svelte';
	import CutSoundControls from './CutSoundControls.svelte';
	import GenerationProgress from './GenerationProgress.svelte';
	import PanelSection from './PanelSection.svelte';
	import RecommendedSaber from './RecommendedSaber.svelte';
	import SavedStages from './SavedStages.svelte';
	import StagePicker from './StagePicker.svelte';

	interface Props {
		editor: EditorState;
		/** Outlives the panel, so that generating goes on while another tab is open. */
		stageLights: StageLights;
	}

	let { editor, stageLights }: Props = $props();

	const colorLabels: [ColorName, string][] = [
		['saberLeft', 'Red saber'],
		['saberRight', 'Blue saber'],
		['environmentLeft', 'Light 1'],
		['environmentRight', 'Light 2'],
		['boostLeft', 'Light 1, second colours'],
		['boostRight', 'Light 2, second colours'],
		['obstacle', 'Walls']
	];
	const stageChoices = stages.map((stage) => ({
		value: stage.environmentName,
		label: stage.displayName,
		environmentName: stage.environmentName
	}));

	let stage = $derived(stageInfo(editor.content.environmentName));

	function setColor(name: ColorName, hex: string): void {
		const colors = editor.content.colors;
		editor.setLevel(withColors(editor.level, colors, { [name]: colorOfHex(hex) }), name);
	}

	async function takeCoverColors(): Promise<void> {
		try {
			const { level } = editor;
			editor.setLevelFrom(level, await withCoverColors(level, editor.content.colors));
		} catch (failure) {
			showToast((failure as Error).message, 'error');
		}
	}
</script>

<div class="flex flex-col gap-3">
	<StagePicker
		label="Stage"
		choices={stageChoices}
		bind:value={
			() => editor.content.environmentName,
			(name) => stageLights.chooseStage(name || 'DefaultEnvironment')
		}
	/>
	{#if stageLights.progress}
		<GenerationProgress progress={stageLights.progress} oncancel={() => stageLights.cancel()} />
	{:else if stageLights.misfit}
		<section class="rounded-lg border border-warning/60 p-3" aria-label="The lights">
			<p class="mb-2 text-sm">
				The lights were made for {stageInfo(stageLights.misfit).displayName} and hardly show here.
			</p>
			<div class="flex flex-wrap gap-1">
				<Button size="small" onclick={() => stageLights.carryOver()}>Carry them over</Button>
				<Button size="small" variant="secondary" onclick={() => void stageLights.makeNew()}>
					Generate new ones
				</Button>
			</div>
		</section>
	{/if}
	{#if stage.simplified}
		<p class="text-sm text-muted">This stage’s model here is simplified.</p>
	{/if}
	<div>
		<PanelSection id="stage-colors" title="Colours">
			<div class="grid grid-cols-2 gap-2">
				{#each colorLabels as [name, label] (name)}
					<ColorField
						{label}
						value={editor.content.colors[name]}
						suggestions={Object.values(editor.content.colors)}
						onchange={(color: string) => setColor(name, color)}
					/>
				{/each}
			</div>
			<div class="flex flex-wrap gap-1">
				<Button size="small" variant="secondary" onclick={takeCoverColors}>
					Colours of the cover
				</Button>
				<Button
					size="small"
					variant="ghost"
					onclick={() => editor.setLevel(withoutColors(editor.level))}
				>
					Stage's own colours
				</Button>
			</div>
		</PanelSection>
		<SavedStages {editor} />
		<RecommendedSaber {editor} />
		<CutSoundControls />
	</div>
</div>
