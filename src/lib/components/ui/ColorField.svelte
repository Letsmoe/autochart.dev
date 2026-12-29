<!--
	@component A colour with its name. Pressing it opens a panel to choose another one: a field from pale to strong and
	dark to bright, the hue, the colour's code and, if given, colours that are already in use.
-->
<script lang="ts">
	import type { ClassValue } from 'svelte/elements';
	import NoteRange from './NoteRange.svelte';
	import { hexOfHsv, hsvOfHex, rgbOfHsv, typedHex, type Hsv } from './hsv';

	interface Props {
		label: string;
		/** Such as `#c81414`. */
		value: string;
		/** Called with every step of a drag. */
		onchange: (value: string) => void;
		/** To choose with one press. */
		suggestions?: string[];
		class?: ClassValue;
	}

	let { label, value, onchange, suggestions = [], class: extraClass }: Props = $props();

	const panelId = $props.id();
	const panelWidth = 248;
	/** At most; only decides whether there is room below the button. */
	const panelHeight = 330;
	const gap = 8;
	const keyStep = 0.02;
	const keySteps: Record<string, [number, number]> = {
		ArrowLeft: [-keyStep, 0],
		ArrowRight: [keyStep, 0],
		ArrowUp: [0, keyStep],
		ArrowDown: [0, -keyStep]
	};

	let button: HTMLButtonElement;
	let isOpen = $state(false);
	let place = $state('');
	let lastChosen = $state.raw<Hsv>();

	/** What was chosen here says more than the colour itself: a grey has no hue, black no strength either. */
	let color = $derived.by(() => {
		if (lastChosen !== undefined && hexOfHsv(lastChosen) === value.toLowerCase()) {
			return lastChosen;
		}
		return hsvOfHex(value);
	});
	/** Paints the note of the hue in the hue. */
	let noteColors = $derived(
		[
			`--note-light: ${hueLight(1)}`,
			`--note-dark: ${hueLight(0.7)}`,
			`--note-edge-color: ${hueLight(0.4)}`
		].join(';')
	);
	let distinctSuggestions = $derived([...new Set(suggestions.map((each) => each.toLowerCase()))]);

	/** The channels of the full hue, as the colours of a note are written. */
	function hueLight(value: number): string {
		return rgbOfHsv({ hue: color.hue, saturation: 1, value }).join(' ');
	}

	function choose(change: Partial<Hsv>): void {
		lastChosen = { ...color, ...change };
		onchange(hexOfHsv(lastChosen));
	}

	/** The panel lies above everything else on the page, so it is placed in the window. */
	function placePanel(event: ToggleEvent): void {
		if (event.newState !== 'open') {
			return;
		}
		const { left, top, bottom } = button.getBoundingClientRect();
		const farthestLeft = window.innerWidth - panelWidth - gap;
		const inline = `left: ${Math.max(gap, Math.min(left, farthestLeft))}px`;
		if (bottom + gap + panelHeight <= window.innerHeight) {
			place = `${inline}; top: ${bottom + gap}px`;
			return;
		}
		const fromBottom = Math.min(window.innerHeight - top + gap, window.innerHeight - panelHeight);
		place = `${inline}; bottom: ${Math.max(gap, fromBottom)}px`;
	}

	function takePoint(event: PointerEvent & { currentTarget: HTMLElement }): void {
		const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
		const share = (part: number) => Math.min(1, Math.max(0, part));
		choose({
			saturation: share((event.clientX - left) / width),
			value: 1 - share((event.clientY - top) / height)
		});
	}

	function press(event: PointerEvent & { currentTarget: HTMLElement }): void {
		event.currentTarget.setPointerCapture(event.pointerId);
		takePoint(event);
	}

	function drag(event: PointerEvent & { currentTarget: HTMLElement }): void {
		if (event.currentTarget.hasPointerCapture(event.pointerId)) {
			takePoint(event);
		}
	}

	function stepWithKey(event: KeyboardEvent): void {
		const step = keySteps[event.key];
		if (step === undefined) {
			return;
		}
		event.preventDefault();
		choose({
			saturation: Math.min(1, Math.max(0, color.saturation + step[0])),
			value: Math.min(1, Math.max(0, color.value + step[1]))
		});
	}

	function takeTyped(event: Event & { currentTarget: HTMLInputElement }): void {
		const hex = typedHex(event.currentTarget.value);
		if (hex !== undefined) {
			onchange(hex);
		}
		event.currentTarget.value = hex || value;
	}

	/** Keys mean something else to the page, such as hotkeys of the editor. */
	function keepKeys(event: KeyboardEvent): void {
		if (isOpen) {
			event.stopPropagation();
		}
	}
</script>

<div class={extraClass} role="presentation" onkeydown={keepKeys}>
	<button
		bind:this={button}
		type="button"
		class="field"
		popovertarget={panelId}
		aria-expanded={isOpen}
	>
		<span class="swatch glow press" style:--swatch={value}></span>
		{label}
	</button>
	<div
		id={panelId}
		popover="auto"
		class="color-panel"
		style="width: {panelWidth}px; {place}"
		role="group"
		aria-label="Choose: {label}"
		onbeforetoggle={placePanel}
		ontoggle={(event) => (isOpen = event.newState === 'open')}
	>
		{#if isOpen}
			<div
				class="area"
				style:--hue="hsl({color.hue} 100% 50%)"
				role="slider"
				tabindex="0"
				aria-label="Strength and brightness"
				aria-valuemin={0}
				aria-valuemax={100}
				aria-valuenow={Math.round(color.saturation * 100)}
				aria-valuetext="{Math.round(color.saturation * 100)}% strong, {Math.round(
					color.value * 100
				)}% bright"
				onpointerdown={press}
				onpointermove={drag}
				onkeydown={stepWithKey}
			>
				<span
					class="handle"
					style:left="{color.saturation * 100}%"
					style:top="{(1 - color.value) * 100}%"
					style:--swatch={value}
				></span>
			</div>
			<NoteRange
				style={noteColors}
				edgeToEdge
				aria-label="Hue"
				min={0}
				max={360}
				bind:value={() => Math.round(color.hue), (hue) => choose({ hue })}
			>
				<span class="rainbow"></span>
			</NoteRange>
			<label class="code">
				Code
				<input
					class="control py-1! font-mono text-sm"
					{value}
					maxlength={7}
					spellcheck="false"
					autocomplete="off"
					onchange={takeTyped}
				/>
			</label>
			{#if distinctSuggestions.length > 0}
				<div class="flex flex-wrap gap-1.5" role="group" aria-label="Colours in use">
					{#each distinctSuggestions as suggestion (suggestion)}
						<button
							type="button"
							class="suggestion glow press"
							style:--swatch={suggestion}
							aria-label="Take {suggestion}"
							title={suggestion}
							aria-pressed={suggestion === value.toLowerCase()}
							onclick={() => onchange(suggestion)}
						></button>
					{/each}
				</div>
			{/if}
		{/if}
	</div>
</div>

<style>
	.field {
		display: flex;
		cursor: pointer;
		align-items: center;
		gap: 0.5rem;
		text-align: left;
		font-size: 0.875rem;
		font-weight: 600;
	}

	.swatch,
	.suggestion {
		--glow-color: var(--swatch);
		border: 2px solid rgb(255 255 255 / 0.3);
		border-radius: 0.5rem;
		background-color: var(--swatch);
	}

	.swatch {
		width: 2.5rem;
		height: 2rem;
		flex-shrink: 0;
	}

	.field:hover .swatch,
	.field[aria-expanded='true'] .swatch,
	.suggestion[aria-pressed='true'] {
		border-color: white;
	}

	.color-panel {
		position: fixed;
		inset: auto;
		margin: 0;
		border: 1px solid rgb(255 255 255 / 0.14);
		border-radius: 0.8rem;
		background-color: rgb(9 16 34 / 0.82);
		padding: 0.85rem;
		color: var(--color-ink);
		backdrop-filter: blur(16px) saturate(1.3);
		box-shadow: 0 10px 34px rgb(0 0 0 / 0.5);
	}

	.color-panel:popover-open {
		display: flex;
		flex-direction: column;
		gap: 0.8rem;
	}

	.area {
		position: relative;
		height: 9rem;
		cursor: crosshair;
		touch-action: none;
		border-radius: 0.5rem;
		background:
			linear-gradient(transparent, black), linear-gradient(90deg, white, transparent), var(--hue);
	}

	.handle {
		position: absolute;
		width: 1.1rem;
		height: 1.1rem;
		pointer-events: none;
		border: 2px solid white;
		border-radius: 50%;
		background-color: var(--swatch);
		box-shadow: 0 0 0 1px rgb(0 0 0 / 0.5);
		translate: -50% -50%;
	}

	.rainbow {
		position: absolute;
		inset: calc(50% - 0.4rem) 0;
		border-radius: 999px;
		background: linear-gradient(90deg, red, yellow, lime, cyan, blue, magenta, red);
	}

	.code {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		font-size: 0.875rem;
		font-weight: 600;
	}

	.suggestion {
		width: 1.75rem;
		height: 1.75rem;
		cursor: pointer;
	}
</style>
