<!-- @component A round button with a symbol, laid over the 3D view. -->
<script lang="ts" module>
	import CornersInIcon from 'phosphor-svelte/lib/CornersInIcon';
	import CornersOutIcon from 'phosphor-svelte/lib/CornersOutIcon';
	import PauseIcon from 'phosphor-svelte/lib/PauseIcon';
	import PlayIcon from 'phosphor-svelte/lib/PlayIcon';
	import SlidersHorizontalIcon from 'phosphor-svelte/lib/SlidersHorizontalIcon';
	import XIcon from 'phosphor-svelte/lib/XIcon';

	const icons = {
		play: PlayIcon,
		pause: PauseIcon,
		settings: SlidersHorizontalIcon,
		enlarge: CornersOutIcon,
		shrink: CornersInIcon,
		close: XIcon
	};
	const filledIcons = ['play', 'pause'];
</script>

<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';

	type Props = HTMLButtonAttributes & {
		icon: keyof typeof icons;
		label: string;
	};

	let { icon, label, ...rest }: Props = $props();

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
	class="glow press grid size-9 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-white/20 aria-expanded:bg-white/20"
>
	<Icon {weight} class="size-5" aria-hidden="true" />
</button>
