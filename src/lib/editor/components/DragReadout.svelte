<!-- @component What a handle in the 3D view is changing, in numbers. Typing them is for `ElementPlace`. -->
<script lang="ts">
	import type { ElementHandles } from '#lib/preview/elementGizmo.ts';
	import { axes } from '../axes';
	import type { ShownValues } from '../shownValues';

	interface Props {
		handles: ElementHandles;
		shown: ShownValues;
	}

	let { handles, shown }: Props = $props();

	const kinds = {
		translate: { label: 'Position', value: 'position', unit: ' m' },
		rotate: { label: 'Turn', value: 'rotation', unit: '°' },
		scale: { label: 'Size', value: 'scale', unit: '' }
	} as const;

	let kind = $derived(kinds[handles]);
</script>

<!-- Said aloud it would never stop while something is pulled -->
<output
	class="pointer-events-none absolute bottom-full left-1/2 mb-1.5 flex -translate-x-1/2 gap-3 rounded-full bg-black/75 px-3 py-1 text-xs whitespace-nowrap tabular-nums"
	aria-label={kind.label}
	aria-live="off"
>
	{#each axes as { name, color }, axis (name)}
		<span><b style:color>{name}</b> {shown[kind.value][axis].toFixed(2)}{kind.unit}</span>
	{/each}
</output>
