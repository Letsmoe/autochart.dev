<!-- @component The brush for light events and the effects over a span. -->
<script lang="ts">
	import { Button, Checkbox, Field, Select, showToast } from '#lib/components/ui/index.ts';
	import type { EditorState } from '../editorState.svelte';
	import { applyEffect, strobeStepBeats, type EffectName } from '../lightEffects';
	import LightColors from './LightColors.svelte';
	import LightLook from './LightLook.svelte';
	import PanelSection from './PanelSection.svelte';

	interface Props {
		editor: EditorState;
		/** Called when the visitor wants the lights explained. */
		onlearn: () => void;
	}

	let { editor, onlearn }: Props = $props();

	const effectOptions = [
		{ value: 'pulse', label: 'Pulse' },
		{ value: 'strobe', label: 'Strobe' },
		{ value: 'wave', label: 'Wave' },
		{ value: 'rainbow', label: 'Rainbow' }
	];
	const stepOptions = [
		{ value: '0.25', label: '1/4 beat' },
		{ value: '0.5', label: '1/2 beat' },
		{ value: '1', label: '1 beat' },
		{ value: '2', label: '2 beats' },
		{ value: '4', label: '1 bar' }
	];

	let effect = $state('pulse');
	let step = $state('1');
	let unchosen = $state<string[]>([]);
	let value = $state(1);

	let lightTracks = $derived(
		editor.tracks.filter((track) => track.kind === 'light' || track.kind === 'group')
	);
	let valueTracks = $derived(editor.tracks.filter((track) => track.kind === 'value'));
	let chosenTracks = $derived(lightTracks.filter((track) => !unchosen.includes(track.name)));

	function toggleTrack(name: string): void {
		if (unchosen.includes(name)) {
			unchosen = unchosen.filter((other) => other !== name);
			return;
		}
		unchosen = [...unchosen, name];
	}

	function apply(): void {
		const span = editor.span;
		if (span === undefined) {
			showToast('Mark a span first: hold Shift and drag over the ruler of the timeline.', 'info');
			return;
		}
		const firstBeat = editor.snapped(editor.tempo.beat(span.firstSeconds));
		const request = {
			effect: effect as EffectName,
			tracks: chosenTracks,
			firstBeat,
			endBeat: editor.snapped(editor.tempo.beat(span.endSeconds)),
			stepBeats: Number(step),
			beatsPerMinute: editor.tempo.beatsPerMinuteAt(firstBeat),
			brush: editor.brush
		};
		const isSlowed =
			['pulse', 'strobe'].includes(effect) && strobeStepBeats(request) > request.stepBeats;
		if (isSlowed) {
			showToast('Slowed down: faster flashing can cause seizures.', 'info');
		}
		editor.apply(applyEffect(editor.difficulty.beatmap, request));
	}
</script>

<div class="flex flex-col gap-3">
	<Button size="small" variant="secondary" class="self-start" onclick={onlearn}>
		How do lights work?
	</Button>
	<p class="text-sm text-muted">
		<strong class="text-ink">Click</strong> the timeline to place a light,
		<strong class="text-ink">Alt-drag</strong> to draw a row of them.
	</p>
	<div class="flex flex-col gap-3" data-tour="light-brush">
		<LightColors {editor} value={editor.brush.color} />
		<LightLook {editor} look={editor.brush} />
	</div>

	<div>
		<PanelSection id="light-effect" title="Effect over the marked span">
			<div class="grid grid-cols-2 gap-2">
				<Select label="Effect" options={effectOptions} bind:value={effect} />
				<Select label="Every" options={stepOptions} bind:value={step} />
			</div>
			<div class="flex max-h-32 flex-wrap gap-x-3 overflow-y-auto text-sm">
				{#each lightTracks as track (track.name)}
					<label
						class="flex items-center gap-1"
						onpointerenter={() => (editor.hoveredTrack = track)}
						onpointerleave={() => (editor.hoveredTrack = undefined)}
					>
						<Checkbox
							checked={!unchosen.includes(track.name)}
							oncheckedchange={() => toggleTrack(track.name)}
						/>
						{track.name}
					</label>
				{/each}
			</div>
			<Button size="small" onclick={apply}>Apply effect</Button>
		</PanelSection>

		{#if valueTracks.length > 0}
			<PanelSection id="light-values" title="Rings and lasers at the cursor">
				<Field label="Speed or value" type="number" min="0" max="20" bind:value />
				<div class="flex flex-wrap gap-1">
					{#each valueTracks as track (track.name)}
						<Button
							size="small"
							variant="secondary"
							onpointerenter={() => (editor.hoveredTrack = track)}
							onpointerleave={() => (editor.hoveredTrack = undefined)}
							onclick={() => editor.placeLight(track, editor.cursorBeat, Number(value))}
						>
							{track.name}
						</Button>
					{/each}
				</div>
			</PanelSection>
		{/if}
	</div>
</div>
