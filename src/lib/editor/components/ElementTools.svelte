<!-- @component In a corner of the 3D view: adding light elements, and hiding the stage around them. -->
<script lang="ts">
	import EyeIcon from 'phosphor-svelte/lib/EyeIcon';
	import EyeSlashIcon from 'phosphor-svelte/lib/EyeSlashIcon';
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import { lastNumber } from '#lib/elements/values.ts';
	import type { EditorState } from '../editorState.svelte';
	import { tellProblem } from '../tellProblem';
	import ElementPalette from './ElementPalette.svelte';
	import Kbd from './Kbd.svelte';

	interface Props {
		editor: EditorState;
		/** The pictures of what can be added are shown. */
		adding: boolean;
	}

	let { editor, adding = $bindable() }: Props = $props();

	const paletteId = $props.id();
	const buttonClass =
		'glow press flex h-8 cursor-pointer items-center gap-2 rounded-md border border-white/15 bg-night/60 px-3 text-sm font-semibold backdrop-blur-md hover:border-white/40';

	let tools: HTMLElement;
	let { elements } = $derived(editor);
	let isStageHidden = $derived.by(() => {
		const { stage, paths } = elements.show;
		const latest = stage.findLast(
			({ beat, brightness }) => brightness !== undefined && beat <= editor.cursorBeat
		);
		return latest?.brightness !== undefined && lastNumber(latest.brightness, paths) === 0;
	});

	function closeOutside(event: PointerEvent): void {
		if (!tools.contains(event.target as Node)) {
			adding = false;
		}
	}

	/** Escape closes only the pictures and leaves the selection alone. */
	function closeWithKey(event: KeyboardEvent): void {
		if (event.key === 'Escape' && adding) {
			event.stopPropagation();
			adding = false;
		}
	}
</script>

<svelte:window onpointerdown={closeOutside} />

<div
	bind:this={tools}
	role="presentation"
	class="pointer-events-none absolute inset-3 flex flex-col items-start gap-2 *:pointer-events-auto"
	onkeydown={closeWithKey}
>
	<div class="flex gap-2" data-tour="element-tools">
		<button
			type="button"
			class={buttonClass}
			aria-expanded={adding}
			aria-controls={paletteId}
			onclick={() => (adding = !adding)}
		>
			<PlusIcon weight="bold" class="size-4" aria-hidden="true" />
			Add an element
			<Kbd action="elementAdd" />
		</button>
		{#if isStageHidden}
			<button
				type="button"
				class={buttonClass}
				title="From the cursor on"
				onclick={() => tellProblem(elements.setStage(1))}
			>
				<EyeIcon weight="bold" class="size-4" aria-hidden="true" />
				Show the stage
			</button>
		{:else}
			<button
				type="button"
				class={buttonClass}
				title="From the cursor on"
				onclick={() => tellProblem(elements.setStage(0))}
			>
				<EyeSlashIcon weight="bold" class="size-4" aria-hidden="true" />
				Hide the stage
			</button>
		{/if}
	</div>
	{#if adding}
		<div
			id={paletteId}
			role="group"
			aria-label="Add an element"
			class="z-30 flex min-h-0 w-full max-w-120 flex-col gap-4 overflow-y-auto rounded-xl border border-white/15 bg-night/85 p-4 backdrop-blur-md"
			onwheel={(event) => event.stopPropagation()}
		>
			<ElementPalette {elements} onadded={() => (adding = false)} />
		</div>
	{/if}
</div>
