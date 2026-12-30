<!-- @component A number of a play on its scale: where people are, where it gets close and where it is unusual. -->
<script lang="ts">
	import CheckIcon from 'phosphor-svelte/lib/CheckIcon';
	import EyeIcon from 'phosphor-svelte/lib/EyeIcon';
	import WarningIcon from 'phosphor-svelte/lib/WarningIcon';
	import type { PlayScale, ScaleVerdict } from '#lib/shared/rankings/playScales.ts';

	let { scale }: { scale: PlayScale } = $props();

	const zoneColors: Record<ScaleVerdict, string> = {
		normal: 'bg-success/35',
		close: 'bg-warning/50',
		unusual: 'bg-hand-left/60'
	};
	const signs = {
		normal: { icon: CheckIcon, color: 'text-success', text: 'Normal' },
		close: { icon: EyeIcon, color: 'text-warning', text: 'Close to the limit' },
		unusual: { icon: WarningIcon, color: 'text-hand-left', text: 'Unusual' }
	};
	let sign = $derived(signs[scale.verdict]);

	function percent(share: number): string {
		return `${(share * 100).toFixed(2)}%`;
	}
</script>

<li>
	<p class="flex items-center gap-1.5 text-sm">
		<sign.icon weight="bold" class={['size-3.5 shrink-0', sign.color]} aria-hidden="true" />
		<span class="truncate font-semibold">{scale.label}</span>
		<span class="ml-auto shrink-0 text-xs text-muted tabular-nums">{scale.value}</span>
		<span class="sr-only">{sign.text}</span>
	</p>
	<div class="relative h-5" aria-hidden="true">
		<div class="absolute inset-x-0 top-1.5 flex h-2 gap-0.5 overflow-hidden rounded-full">
			{#each scale.zones as zone (zone.from)}
				<span class={zoneColors[zone.verdict]} style:flex-grow={zone.to - zone.from}></span>
			{/each}
		</div>
		{#each scale.otherPositions as position, index (index)}
			<span
				class="absolute top-1 h-3 w-0.5 -translate-x-1/2 rounded-full bg-white/45"
				style:left={percent(position)}
			></span>
		{/each}
		<span
			class="absolute top-0.5 size-4 -translate-x-1/2 rounded-full border-2 border-night bg-ink"
			style:left={percent(scale.position)}
		></span>
	</div>
	<p class="flex justify-between text-xs leading-none text-muted">
		<span>{scale.low}</span>
		<span>{scale.high}</span>
	</p>
</li>
