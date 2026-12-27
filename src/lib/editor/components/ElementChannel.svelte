<!-- @component One colour channel of a light element: its colour, the light it follows and its effect. -->
<script lang="ts">
	import { ColorField, Select, Slider } from '#lib/components/ui/index.ts';
	import type { Channel, EffectType, LightDriver } from '#lib/elements/model.ts';
	import type { EditorState } from '../editorState.svelte';
	import { namedColor } from '../timelineModel';

	interface Props {
		editor: EditorState;
		name: string;
		index: number;
		channel: Channel;
		/** Of all channels at the cursor. */
		colors: string[];
	}

	let { editor, name, index, channel, colors }: Props = $props();

	const ownColor = 'own';
	const firstOwnColor = '#ff2d8e';
	const colorOptions = [
		{ value: 'left', label: 'Left colour' },
		{ value: 'right', label: 'Right colour' },
		{ value: 'white', label: 'White' },
		{ value: 'leftBoost', label: 'Left boost' },
		{ value: 'rightBoost', label: 'Right boost' },
		{ value: 'light', label: 'As the light' },
		{ value: ownColor, label: 'Own colour' }
	];
	const effectOptions = [
		{ value: 'steady', label: 'None' },
		{ value: 'pulse', label: 'Pulse' },
		{ value: 'breathe', label: 'Breathe' },
		{ value: 'chase', label: 'Chase the copies' },
		{ value: 'sweep', label: 'Sweep along' },
		{ value: 'flow', label: 'Flow along' }
	];
	const speedOptions = [
		{ value: '2', label: 'Twice a beat' },
		{ value: '1', label: 'Every beat' },
		{ value: '0.5', label: 'Every 2 beats' },
		{ value: '0.25', label: 'Every bar' },
		{ value: '0.125', label: 'Every 2 bars' }
	];

	let color = $derived(colors[index]);
	let isOwnColor = $derived(color.startsWith('#'));
	let swatch = $derived(namedColor(color, editor.content.colors));
	/** The light tracks of the timeline, and the light followed now even if the stage has no such track. */
	let lightOptions = $derived.by(() => {
		const options = [{ value: 'always', label: 'Always on' }];
		for (const track of editor.tracks) {
			if (track.kind === 'light') {
				options.push({ value: `event ${track.type}`, label: track.name });
			}
			if (track.kind === 'group') {
				options.push({ value: `group ${track.group}`, label: track.name });
			}
		}
		const current = lightValue(channel.light);
		if (!options.some((option) => option.value === current)) {
			options.push({ value: current, label: 'As on the last stage' });
		}
		return options;
	});

	function lightValue(light: LightDriver): string {
		if (light === 'always') {
			return light;
		}
		const [[kind, number]] = Object.entries(light);
		return `${kind} ${number}`;
	}

	function lightOf(value: string): LightDriver {
		const [kind, number] = value.split(' ');
		if (kind === 'event') {
			return { event: Number(number) };
		}
		if (kind === 'group') {
			return { group: Number(number) };
		}
		return 'always';
	}

	function change(values: Partial<Channel>, joinKey = ''): void {
		editor.elements.changeChannel(index, values, joinKey);
	}

	/** A cue can change colours, so this one is changed at the cursor. */
	function changeColor(value: string): void {
		let next = value;
		if (value === ownColor) {
			next = firstOwnColor;
		}
		editor.elements.changeShown({ color: colors.with(index, next) }, `element-color-${index}`);
	}

	const percent = (share: number) => `${Math.round(share * 100)}%`;
</script>

<details class="rounded-lg border border-line bg-night/40" open={index === 0}>
	<summary class="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm font-semibold">
		<span
			class="size-4 rounded-full border border-white/30"
			style:background-color={swatch}
			style:box-shadow="0 0 10px {swatch}"
		></span>
		{name}
	</summary>
	<div class="grid grid-cols-2 gap-2 px-3 pb-3">
		<Select
			label="Colour"
			options={colorOptions}
			bind:value={
				() => {
					if (isOwnColor) {
						return ownColor;
					}
					return color;
				},
				changeColor
			}
		/>
		<Select
			label="Follows"
			options={lightOptions}
			bind:value={() => lightValue(channel.light), (value) => change({ light: lightOf(value) })}
		/>
		{#if isOwnColor}
			<ColorField
				label="Own colour"
				value={color}
				suggestions={Object.values(editor.content.colors)}
				onchange={changeColor}
				class="col-span-2"
			/>
		{/if}
		<Select
			label="Effect"
			options={effectOptions}
			bind:value={() => channel.effect, (value: string) => change({ effect: value as EffectType })}
		/>
		<Select
			label="How often"
			options={speedOptions}
			disabled={channel.effect === 'steady'}
			bind:value={
				() => String(Math.abs(channel.speed)), (value) => change({ speed: Number(value) })
			}
		/>
		<Slider
			label="Brightness"
			min={0}
			max={2}
			step={0.05}
			format={percent}
			bind:value={
				() => channel.brightness,
				(brightness) => change({ brightness }, `element-brightness-${index}`)
			}
		/>
		<Slider
			label="While off"
			min={0}
			max={1}
			step={0.05}
			format={percent}
			disabled={color === 'light' || channel.light === 'always'}
			bind:value={() => channel.rest, (rest) => change({ rest }, `element-rest-${index}`)}
		/>
	</div>
</details>
