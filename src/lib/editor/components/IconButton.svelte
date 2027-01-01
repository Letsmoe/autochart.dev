<!-- @component A button of the editor that shows a symbol instead of its name, with its hotkey below. -->
<script lang="ts" module>
	import ArrowUUpLeftIcon from 'phosphor-svelte/lib/ArrowUUpLeftIcon';
	import ArrowUUpRightIcon from 'phosphor-svelte/lib/ArrowUUpRightIcon';
	import ClipboardIcon from 'phosphor-svelte/lib/ClipboardIcon';
	import EqualizerIcon from 'phosphor-svelte/lib/EqualizerIcon';
	import EyeIcon from 'phosphor-svelte/lib/EyeIcon';
	import FlipHorizontalIcon from 'phosphor-svelte/lib/FlipHorizontalIcon';
	import GraduationCapIcon from 'phosphor-svelte/lib/GraduationCapIcon';
	import KeyboardIcon from 'phosphor-svelte/lib/KeyboardIcon';
	import MinusIcon from 'phosphor-svelte/lib/MinusIcon';
	import PauseIcon from 'phosphor-svelte/lib/PauseIcon';
	import PlayIcon from 'phosphor-svelte/lib/PlayIcon';
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import RepeatIcon from 'phosphor-svelte/lib/RepeatIcon';
	import SelectionIcon from 'phosphor-svelte/lib/SelectionIcon';
	import UsersIcon from 'phosphor-svelte/lib/UsersIcon';
	import XIcon from 'phosphor-svelte/lib/XIcon';

	const icons = {
		close: XIcon,
		undo: ArrowUUpLeftIcon,
		redo: ArrowUUpRightIcon,
		play: PlayIcon,
		pause: PauseIcon,
		keyboard: KeyboardIcon,
		tours: GraduationCapIcon,
		minus: MinusIcon,
		plus: PlusIcon,
		paste: ClipboardIcon,
		spectrogram: EqualizerIcon,
		repeat: RepeatIcon,
		select: SelectionIcon,
		sides: FlipHorizontalIcon,
		people: UsersIcon,
		viewers: EyeIcon
	};
	const filledIcons = ['play', 'pause'];

	export type IconName = keyof typeof icons;
</script>

<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import Kbd from './Kbd.svelte';

	type Props = HTMLButtonAttributes & {
		icon: IconName;
		label: string;
		/** The action whose hotkey does the same. */
		action?: string;
		/** The one button that stands out. */
		main?: boolean;
	};

	let { icon, label, action, main = false, ...rest }: Props = $props();

	let Icon = $derived(icons[icon]);
	let weight = $derived.by((): 'fill' | 'bold' => {
		if (filledIcons.includes(icon)) return 'fill';
		return 'bold';
	});
</script>

<button
	type="button"
	{...rest}
	aria-label={label}
	title={label}
	class={[
		'glow press flex shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 disabled:cursor-default disabled:opacity-35',
		main
			? 'size-11 rounded-full bg-linear-to-b from-[#1691ff] to-hand-right-strong text-white shadow-[0_0_18px_rgb(22_145_255/0.45)] hover:brightness-120'
			: 'min-h-8 min-w-8 rounded-md px-1 text-muted enabled:hover:bg-raised enabled:hover:text-ink aria-pressed:bg-raised aria-pressed:text-ink'
	]}
>
	<Icon {weight} class="size-5" aria-hidden="true" />
	{#if action}
		<Kbd {action} plain class={[main && 'text-[0.55rem]! opacity-85!']} />
	{/if}
</button>
